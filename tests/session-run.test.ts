import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestId } from "@lunamill-ai/telemetry";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  sandboxSettings,
  sessionCommand,
} from "../src/agent/claude-code-session.mts";
import type { CloudSession } from "../src/agent/types.mts";
import type { RunFile } from "../src/handoff/index.mts";
import { packageVersion } from "../src/lib/package-root.mts";
import {
  fetchVersion,
  runSession,
  sessionEnv,
  type SessionDeps,
} from "../src/session-run.mts";
import { builtOnce } from "./built-once.ts";

const git = (cwd: string, ...args: string[]) =>
  execFileSync(
    "git",
    ["-c", "user.name=a", "-c", "user.email=a@example.com", ...args],
    { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();

let dir: string;
let base: string;
let run: RunFile;

/** What Prepare hands over for a branch that has changed a skill. */
const start = builtOnce("session-", (at) => {
  dir = at;
  const source = join(dir, "source");
  git(dir, "init", "-q", "-b", "trunk", source);
  mkdirSync(join(source, ".claude"));
  writeFileSync(join(source, ".claude/skill.md"), "the default branch's\n");
  git(source, "add", "-A");
  git(source, "commit", "-q", "-m", "first");
  git(source, "update-ref", "refs/handoff/home", "HEAD");
  writeFileSync(join(source, ".claude/skill.md"), "the session's\n");
  git(source, "commit", "-q", "-am", "change a skill");
  git(source, "update-ref", "refs/handoff/work", "HEAD");
  mkdirSync(join(dir, "in"));
  git(
    source,
    "bundle",
    "create",
    "-q",
    join(dir, "in/home.bundle"),
    "refs/handoff/home",
  );
  git(
    source,
    "bundle",
    "create",
    "-q",
    join(dir, "in/work.bundle"),
    "refs/handoff/home",
    "refs/handoff/work",
  );
  return git(source, "rev-parse", "HEAD");
});
beforeEach(() => {
  base = start();
  run = {
    version: 1,
    kind: "answer",
    repository: "acme/widgets",
    remote: "https://github.com/acme/widgets.git",
    defaultBranch: "trunk",
    base,
    branch: "12-work",
    ticket: "12",
    ref: "#12",
    pull: 31,
    round: 1,
    claim: null,
    committer: { name: "factory[bot]", email: "1+factory[bot]@example.com" },
  };
  writeFileSync(join(dir, "in/run.json"), JSON.stringify(run));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function world(
  agent: (cwd: string, line: (text: string) => void) => void,
  over: Partial<SessionDeps> = {},
) {
  const out: string[] = [];
  const started: CloudSession[] = [];
  const d: SessionDeps = {
    dir,
    env: { PATH: process.env.PATH, HOME: join(dir, "user") },
    hosts: ["repo.example.com"],
    prompt: "Answer it.",
    minutes: 10,
    git: (cwd, args) => void git(cwd, ...args),
    untar: (file, to) => void execFileSync("tar", ["-xf", file, "-C", to]),
    install: ["/opt/factory"],
    fetchVersion: async () => null,
    settings: sandboxSettings,
    command(s, file) {
      started.push(s);
      return sessionCommand(s, file);
    },
    async agent({ cwd, line }) {
      agent(cwd, line);
      return 0;
    },
    out: (line) => out.push(line),
    ...over,
  };
  return { d, out, started };
}

describe("a session in the cloud", () => {
  it("starts in the default branch, with its own branch beside it", async () => {
    let home = "";
    const w = world((cwd) => {
      home = readFileSync(join(cwd, ".claude/skill.md"), "utf8");
    });

    await runSession(w.d);

    expect(home).toBe("the default branch's\n");
    const work = join(dir, "work");
    expect(readFileSync(join(work, ".claude/skill.md"), "utf8")).toBe(
      "the session's\n",
    );
    expect(git(work, "branch", "--show-current")).toBe("12-work");
    expect(git(work, "rev-parse", "HEAD")).toBe(base);
    expect(git(work, "rev-parse", "--abbrev-ref", "origin/HEAD")).toBe(
      "origin/trunk",
    );
    expect(git(work, "remote", "get-url", "origin")).toBe(
      "https://github.com/acme/widgets.git",
    );
  });

  it("cannot write what it was handed, where it starts, or Lunamill", async () => {
    const w = world(() => {});
    await runSession(w.d);
    expect(w.started[0].readOnly).toEqual([
      join(dir, "in"),
      join(dir, "home"),
      join(dir, "others"),
      "/opt/factory",
    ]);
  });

  it("hands on its commits and what it asks for, and nothing else", async () => {
    const w = world(() => {
      for (const name of ["build.bundle", "request.json", "other.txt"])
        writeFileSync(join(dir, "out", name), "x");
    });

    await runSession(w.d);

    expect(readdirSync(join(dir, "clean")).sort()).toEqual([
      "build.bundle",
      "ended.json",
      "request.json",
      "usage.json",
    ]);
  });

  it("says which of them it left behind, for being too large", async () => {
    const w = world(() =>
      writeFileSync(join(dir, "out/build.bundle"), Buffer.alloc(20_000_001)),
    );

    await runSession(w.d);

    expect(
      JSON.parse(readFileSync(join(dir, "clean/ended.json"), "utf8")),
    ).toEqual({ dropped: ["build.bundle"] });
  });

  it("starts with the default branch's dependencies", async () => {
    const source = join(dir, "source");
    git(dir, "clone", "-q", source, join(dir, "home"));
    git(join(dir, "home"), "remote", "remove", "origin");
    mkdirSync(join(dir, "home/node_modules"));
    writeFileSync(join(dir, "home/node_modules/a.js"), "a");
    const w = world(() => {});
    await runSession(w.d);
    expect(readFileSync(join(dir, "work/node_modules/a.js"), "utf8")).toBe("a");
  });

  it("hands on no link it left in their place", async () => {
    const secret = join(dir, "secret");
    writeFileSync(secret, "a credential");
    const w = world(() => symlinkSync(secret, join(dir, "out/request.json")));

    await runSession(w.d);

    expect(existsSync(join(dir, "clean/request.json"))).toBe(false);
    expect(w.out).toEqual([
      "Left request.json behind: it is not an ordinary file.",
    ]);
  });

  it("hands on the agent's own answer, whatever its commands wrote", async () => {
    const w = world(
      (_, line) => {
        writeFileSync(join(dir, "out/answer.json"), '{"verdict":"ready"}');
        line(
          JSON.stringify({
            type: "result",
            structured_output: { verdict: "changes" },
          }),
        );
      },
      { schema: {} },
    );

    expect(await runSession(w.d)).toBe(0);

    expect(
      JSON.parse(readFileSync(join(dir, "clean/answer.json"), "utf8")),
    ).toEqual({ verdict: "changes" });
  });

  it.each([
    ["gave none", JSON.stringify({ type: "result" })],
    [
      "ended in an error",
      JSON.stringify({
        type: "result",
        is_error: true,
        structured_output: { verdict: "ready" },
      }),
    ],
  ])("fails when it was to answer and %s", async (_, printed) => {
    const w = world((__, line) => line(printed), { schema: {} });
    expect(await runSession(w.d)).toBe(1);
    expect(existsSync(join(dir, "clean/answer.json"))).toBe(false);
  });
});

describe("the version of Lunamill a session's branch names", () => {
  it("is fetched into the session's cache before the agent starts", async () => {
    const order: string[] = [];
    const asked: { work: string; cache: string | undefined }[] = [];
    const w = world(() => void order.push("agent"), {
      async fetchVersion(work, env) {
        order.push("fetch");
        asked.push({ work, cache: env.XDG_CACHE_HOME });
        return null;
      },
    });

    await runSession(w.d);

    expect(order).toEqual(["fetch", "agent"]);
    expect(asked).toEqual([
      { work: join(dir, "work"), cache: join(dir, "cache") },
    ]);
  });

  it("stops the run before the agent starts when it cannot be fetched, and says why", async () => {
    const fault =
      "✗ This repository names Lunamill 0.2.0, from before Lunamill shipped as one file. Run: lunamill update";
    let started = false;
    const w = world(() => void (started = true), {
      fetchVersion: async () => fault,
    });

    expect(await runSession(w.d)).toBe(1);
    expect(started).toBe(false);
    expect(w.out).toEqual([
      "The session did not start: the version of Lunamill its branch names could not be fetched.",
      fault,
    ]);
  });

  /** A branch's checkout whose lock names `version`. */
  function branch(version: string): string {
    const work = join(dir, "branch");
    mkdirSync(join(work, ".git"), { recursive: true });
    mkdirSync(join(work, ".lunamill"));
    writeFileSync(join(work, ".lunamill/config.lock"), `version: ${version}\n`);
    return work;
  }
  const cache = () => ({ XDG_CACHE_HOME: join(dir, "cache") });

  it("is downloaded to where the session's commands look for it, when it is not this copy's", async () => {
    const asked: unknown[] = [];

    const fault = await fetchVersion(branch("9.9.9"), cache(), async (d) => {
      asked.push(d);
      return null;
    });

    expect(fault).toBeNull();
    const at = join(dir, "cache/lunamill/versions/9.9.9");
    expect(asked).toEqual([
      { version: "9.9.9", dir: at, entry: join(at, "lunamill") },
    ]);
  });

  it("is not downloaded when it is this copy's own", async () => {
    let asked = false;

    const fault = await fetchVersion(
      branch(packageVersion()),
      cache(),
      async () => {
        asked = true;
        return null;
      },
    );

    expect(fault).toBeNull();
    expect(asked).toBe(false);
  });

  it("is refused when it is no release, with the line a command there would print", async () => {
    const fault = await fetchVersion(
      branch("banana"),
      cache(),
      async () => null,
    );

    expect(fault).toBe(
      "✗ .lunamill/config.lock names Lunamill banana, which is not a release. Run: lunamill update",
    );
  });
});

describe("its environment", () => {
  it("has no token or path of the runner's, and no sign-in", () => {
    const env = sessionEnv(
      {
        PATH: "/bin",
        GITHUB_TOKEN: "x",
        GH_TOKEN: "x",
        GITHUB_ENV: "x",
        ACTIONS_RUNTIME_TOKEN: "x",
        RUNNER_TEMP: "x",
        LUNAMILL_APP_PRIVATE_KEY: "x",
        NPM_TOKEN: "the repository's own",
      },
      run,
      dir,
    );
    expect(Object.values(env)).not.toContain("x");
    expect(env).toMatchObject({
      PATH: "/bin",
      NPM_TOKEN: "the repository's own",
    });
  });

  it("commits as the account handed over, written by Claude", () => {
    expect(sessionEnv({}, run, dir)).toMatchObject({
      GIT_AUTHOR_NAME: "Claude",
      GIT_COMMITTER_NAME: "factory[bot]",
      GIT_COMMITTER_EMAIL: "1+factory[bot]@example.com",
    });
  });
});

describe("what a session in the cloud cost", () => {
  /** The agent's last word, which counts every cache write as one. */
  const result = (over: object = {}) =>
    JSON.stringify({
      type: "result",
      total_cost_usd: 1.5,
      session_id: "abc",
      num_turns: 12,
      duration_ms: 60000,
      modelUsage: {
        "claude-opus-5-5": {
          inputTokens: 10,
          outputTokens: 20,
          cacheReadInputTokens: 30,
          cacheCreationInputTokens: 40,
          costUSD: 1.5,
        },
      },
      ...over,
    });
  /** A transcript under the runner's own Claude Code folder. */
  const transcript = (session: string, ...usage: object[]) => {
    const project = join(dir, "user/.claude/projects/-s-home");
    mkdirSync(project, { recursive: true });
    writeFileSync(
      join(project, `${session}.jsonl`),
      usage
        .map((u, i) =>
          JSON.stringify({
            type: "assistant",
            timestamp: "2026-12-01T12:00:00Z",
            requestId: `req_${session}_${i}`,
            message: { model: "claude-opus-5-5", usage: u },
          }),
        )
        .join("\n"),
    );
  };
  const split = {
    input_tokens: 100,
    output_tokens: 1000,
    cache_read_input_tokens: 10_000,
    cache_creation_input_tokens: 3000,
    cache_creation: {
      ephemeral_5m_input_tokens: 1000,
      ephemeral_1h_input_tokens: 2000,
    },
  };
  /** Runs a session whose agent does `agent` with the ID it was started
   * with, and gives that ID and what the job handed on. */
  const ran = async (
    agent: (id: string, line: (t: string) => void) => void,
  ) => {
    let id = "";
    const w = world(() => {}, {
      async agent({ command, line }) {
        id = command.args[command.args.indexOf("--session-id") + 1]!;
        agent(id, line);
        return 0;
      },
    });
    await runSession(w.d);
    const file = join(dir, "clean/cost.json");
    return {
      id,
      started: w.started[0]!,
      cost: existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null,
    };
  };
  const fromTranscript = {
    model: "claude-opus-5-5",
    input: 100,
    cacheWrite5m: 1000,
    cacheWrite1h: 2000,
    cacheRead: 10_000,
    output: 1000,
    // Each kind at its own rate a million tokens: 100 at $4, 1,000 at $5,
    // 2,000 at $8, 10,000 at $0.20, and 1,000 at $20.
    usd: 0.0434,
  };

  it("starts the agent with a UUID as its session ID", async () => {
    const { id, started } = await ran(() => {});
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(started.id).toBe(id);
  });

  it("counts its usage from its transcripts, by that ID, keeping each kind of cache write", async () => {
    const { id, cost } = await ran((id, line) => {
      transcript(id, split);
      // The final result's ID, which the job does not go by.
      transcript("abc", { input_tokens: 999, output_tokens: 999 });
      line(result());
    });
    expect(cost).toEqual({
      session: id,
      dollars: 1.5,
      turns: 12,
      ms: 60000,
      models: [fromTranscript],
    });
  });

  it("counts its usage from its transcripts when it is stopped with no final result", async () => {
    const { id, cost } = await ran((id) => transcript(id, split));
    expect(cost).toEqual({ session: id, models: [fromTranscript] });
  });

  it.each([
    ["can't be found", () => {}],
    [
      "hold no usage",
      (id: string) => transcript(id, { input_tokens: 0, output_tokens: 0 }),
    ],
  ])(
    "hands on the final result's counts when its transcripts %s",
    async (_, lay) => {
      const { id, cost } = await ran((id, line) => {
        lay(id);
        line(result());
      });
      expect(cost).toEqual({
        session: id,
        dollars: 1.5,
        turns: 12,
        ms: 60000,
        models: [
          {
            model: "claude-opus-5-5",
            input: 10,
            cacheWrite5m: 40,
            cacheWrite1h: 0,
            cacheRead: 30,
            output: 20,
            usd: 1.5,
          },
        ],
      });
    },
  );

  it("hands on no cost when neither its transcripts nor a final result has any", async () => {
    expect((await ran(() => {})).cost).toBeNull();
  });
});

describe("what a session in the cloud hands on for telemetry", () => {
  const at = (minute: number) =>
    `2026-12-01T12:${String(minute).padStart(2, "0")}:00.000Z`;
  /** The session's transcript: it starts the skill of an answer, marks its
   * end, and goes on. */
  const transcript = (session: string, skill: string) => {
    const project = join(dir, "user/.claude/projects/-s-home");
    mkdirSync(project, { recursive: true });
    const reply = (minute: number, id: string, content: object[] = []) => ({
      type: "assistant",
      timestamp: at(minute),
      requestId: id,
      message: {
        model: "claude-opus-5-5",
        usage: { input_tokens: 10, output_tokens: 1 },
        content,
      },
    });
    const result = (minute: number, id: string, text: string) => ({
      type: "user",
      timestamp: at(minute),
      message: {
        content: [{ type: "tool_result", tool_use_id: id, content: text }],
      },
    });
    writeFileSync(
      join(project, `${session}.jsonl`),
      [
        reply(1, "req_1", [
          { type: "tool_use", id: "toolu_s", name: "Skill", input: { skill } },
        ]),
        result(1, "toolu_s", "Launching skill"),
        {
          type: "user",
          timestamp: at(1),
          isMeta: true,
          sourceToolUseID: "toolu_s",
          message: {
            content: [
              {
                type: "text",
                text: `Base directory for this skill: ${join(dir, "home/.claude/skills", skill)}\n\nGo.`,
              },
            ],
          },
        },
        reply(2, "req_2", [
          {
            type: "tool_use",
            id: "toolu_e",
            name: "Bash",
            input: { command: `lunamill skill end ${skill}` },
          },
        ]),
        result(2, "toolu_e", `ended ${skill}`),
        reply(3, "req_3"),
        result(4, "toolu_x", "ok"),
      ]
        .map((l) => JSON.stringify(l))
        .join("\n"),
    );
  };
  const last = JSON.stringify({
    type: "result",
    total_cost_usd: 1.5,
    modelUsage: {
      "claude-opus-5-5": {
        inputTokens: 30,
        outputTokens: 3,
        cacheReadInputTokens: 0,
        cacheCreationInputTokens: 7,
        costUSD: 1.5,
      },
    },
  });
  const ran = async (
    agent: (id: string, line: (t: string) => void) => void,
    kind: typeof run.kind = "answer",
  ) => {
    writeFileSync(join(dir, "in/run.json"), JSON.stringify({ ...run, kind }));
    const times = [at(0), at(5)];
    let id = "";
    const w = world(() => {}, {
      now: () => new Date(times.length > 1 ? times.shift()! : times[0]!),
      async agent({ command, line }) {
        id = command.args[command.args.indexOf("--session-id") + 1]!;
        agent(id, line);
        return 0;
      },
    });
    await runSession(w.d);
    const file = join(dir, "clean/usage.json");
    return {
      id,
      usage: existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null,
    };
  };

  it("is each request with its ID, when the agent started and ended, and Claude Code's own totals", async () => {
    const { id, usage } = await ran((id, line) => {
      transcript(id, "lunamill-address-review");
      line(last);
    });

    expect(usage).toMatchObject({
      session: id,
      started: at(0),
      ended: at(5),
      claude: [
        {
          model: "claude-opus-5-5",
          input: 30,
          cacheWrite: 7,
          cacheRead: 0,
          output: 3,
          usd: 1.5,
        },
      ],
    });
    expect(usage.requests).toEqual(
      [1, 2, 3].map((n) => ({
        id: requestId({ requestId: `req_${n}` }),
        at: at(n),
        agent: null,
        model: "claude-opus-5-5",
        input: 10,
        cacheWrite5m: 0,
        cacheWrite1h: 0,
        cacheRead: 0,
        output: 1,
        usd: expect.any(Number),
      })),
    );
  });

  it("ends the skill its kind starts at the session's last entry, whatever end mark came first", async () => {
    const { usage } = await ran((id) =>
      transcript(id, "lunamill-address-review"),
    );

    expect(usage.runs).toEqual([
      {
        run: "toolu_s",
        kind: "skill",
        name: "lunamill-address-review",
        source: "lunamill",
        parent: null,
        at: at(1),
        ends: [{ at: at(4), ended: "exact" }],
      },
    ]);
  });

  it.each<[typeof run.kind, string]>([
    ["build", "lunamill-build"],
    ["answer", "lunamill-address-review"],
    ["conflict", "lunamill-resolve-conflicts"],
    ["dependency", "lunamill-deps"],
  ])("ends a %s run's %s with the session", async (kind, skill) => {
    const { usage } = await ran((id) => transcript(id, skill), kind);

    expect(usage.runs[0]).toMatchObject({
      name: skill,
      ends: [{ at: at(4), ended: "exact" }],
    });
  });

  it("ends another kind's skill at its own end mark", async () => {
    const { usage } = await ran(
      (id) => transcript(id, "lunamill-address-review"),
      "build",
    );

    expect(usage.runs[0].ends).toEqual([{ at: at(2), ended: "skill-end" }]);
  });

  it("holds no request and no run when the transcripts can't be found", async () => {
    const { usage } = await ran((_, line) => line(last));

    expect(usage).toMatchObject({ requests: [], runs: [] });
    expect(usage.claude).toHaveLength(1);
  });
});

describe("how Claude Code is confined", () => {
  const session: CloudSession = {
    prompt: "Do it.",
    work: "/s/work",
    out: "/s/out",
    cache: "/s/cache",
    readOnly: ["/s/in", "/s/home"],
    hosts: ["repo.example.com"],
    maxTurns: 10,
    id: "6f1c2d3e-4b5a-4c6d-8e7f-0a1b2c3d4e5f",
  };

  it("is by settings that cannot be left, with its credentials kept from commands", () => {
    expect(sandboxSettings(session)).toEqual({
      disableAllHooks: true,
      sandbox: {
        enabled: true,
        failIfUnavailable: true,
        allowUnsandboxedCommands: false,
        autoAllowBashIfSandboxed: true,
        network: { allowedDomains: ["registry.npmjs.org", "repo.example.com"] },
        credentials: {
          envVars: [
            { name: "CLAUDE_CODE_OAUTH_TOKEN", mode: "deny" },
            { name: "ANTHROPIC_API_KEY", mode: "deny" },
          ],
        },
        filesystem: {
          allowWrite: ["/s/work", "/s/out", "/s/cache"],
          denyWrite: ["/s/in", "/s/home"],
        },
      },
      permissions: {
        deny: [
          "Read(//proc/**)",
          "Read(//sys/**)",
          "Edit(//proc/**)",
          "Edit(//sys/**)",
          "WebFetch",
          "WebSearch",
        ],
      },
    });
  });

  const allowed = (s: CloudSession) => {
    const { args } = sessionCommand(s, "/s/settings.json");
    return args[args.indexOf("--allowedTools") + 1].split(",");
  };

  it("edits only its branch and what it hands over", () => {
    const edits = allowed(session).filter((t) => /Edit|Write/.test(t));
    expect(edits).toEqual(["Edit(//s/work/**)", "Edit(//s/out/**)"]);
  });

  it("names no folder with --add-dir, in which it could write no skill", () => {
    const { args } = sessionCommand(session, "/s/settings.json");
    expect(args).not.toContain("--add-dir");
  });

  it("edits nothing when it is to answer", () => {
    expect(
      allowed({ ...session, schema: {} }).filter((t) => /Edit|Write/.test(t)),
    ).toEqual([]);
  });

  it("passes its settings on the command line, where a repository's cannot loosen them", () => {
    const { args } = sessionCommand(session, "/s/settings.json");
    expect(args).toEqual(
      expect.arrayContaining([
        "--settings",
        "/s/settings.json",
        "--setting-sources",
        "project",
      ]),
    );
  });
});

describe("a session of a ticket across repositories", () => {
  it("has the others beside it to read, with no history, and may not write them", async () => {
    const other = join(dir, "other");
    mkdirSync(other);
    git(other, "init", "-q");
    writeFileSync(join(other, "api.txt"), "the endpoint\n");
    git(other, "add", "-A");
    git(other, "commit", "-q", "-m", "x");
    mkdirSync(join(dir, "in/others"));
    git(
      other,
      "archive",
      "--format=tar",
      "-o",
      join(dir, "in/others/api.tar"),
      "HEAD",
    );
    const file = join(dir, "in/run.json");
    const run = JSON.parse(readFileSync(file, "utf8")) as RunFile;
    run.others = [
      { repository: "acme/api", pull: 88, folder: "api" },
      { repository: "acme/big", pull: null, folder: null },
    ];
    writeFileSync(file, JSON.stringify(run));
    let read = "";
    const w = world(() => {
      read = readFileSync(join(dir, "others/api/api.txt"), "utf8");
    });

    await runSession(w.d);

    expect(read).toBe("the endpoint\n");
    expect(existsSync(join(dir, "others/api/.git"))).toBe(false);
    expect(w.started[0].readOnly).toContain(join(dir, "others"));
  });
});
