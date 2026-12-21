import type { Settings } from "../src/config.mts";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  readdirSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { load } from "js-yaml";
import { parse } from "yaml";
import { resolveFiles, type Resolved } from "../src/config.mts";
import { NoDefaultBranch } from "../src/lib/default-branch.mts";
import {
  factoryHooks,
  hasAnyFactoryHook,
  hasFactoryHooks,
  pullIn,
  launcherPath,
  withHooks,
  withoutHooks,
  main,
  PACKAGE,
  partsOn,
  plan,
} from "../src/sync.mts";
import { LUNAMILL_FILE, REVIEW_FILE } from "../src/workflow-files.mts";
import { LUNAMILL_COLUMNS } from "./lunamill-columns";
import { CODE_HOST, mergeWithoutCredentials } from "./settings-fixture";
import { TOOLS } from "../src/tools.mts";
import { fakeCredential } from "./fake-tools";
import { into } from "./printed";

// A made-up package and an empty repository beside it.
let dir: string;
let pkg: string;
let root: string;

const put = (base: string, path: string, text: string) => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), text);
};
const read = (path: string) =>
  existsSync(join(root, path)) ? readFileSync(join(root, path), "utf8") : null;

const settings = (raw: Record<string, unknown> = {}) => ({
  version: 1,
  repository: "o/r",
  "code-host": CODE_HOST,
  ...raw,
  merge: mergeWithoutCredentials(raw.merge),
});

/** The settings `raw` writes, resolved as `lunamill sync` resolves them. */
const resolved = (raw: Record<string, unknown>): Promise<Resolved> =>
  resolveFiles({
    readFile: () => JSON.stringify(raw),
    exists: () => true,
    hasPackage: () => true,
    listFiles: () => [],
    loadYaml: async () => load,
    out: () => {},
    err: () => {},
    root,
  });
const FULL = {
  tickets: { board: 3, columns: LUNAMILL_COLUMNS },
  merge: { automatic: { allow: ["docs/**"] } },
};

const NO_REMOTE =
  "✗ repository: .lunamill/config.yaml says o/r, and no remote here is o/r. Add the remote, or change the line and run lunamill sync.";

/** A sync of the made-up package into the repository, whose default branch
 * is `branch`, or cannot be told when that is null, for the reason the
 * line NO_REMOTE gives. */
async function sync(
  argv: string[] = [],
  s: Record<string, unknown> = settings(FULL),
  branch: string | null = "main",
  extra: { announce?: boolean; pullIn?: string | null } = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await main(argv, {
    root,
    pkg,
    settings: () => resolved(s),
    stale: async () => null,
    defaultBranch: async () => {
      if (branch === null) throw new NoDefaultBranch(NO_REMOTE);
      return branch;
    },
    out: into(out),
    err: into(err),
    ...extra,
  });
  return { code, out, err };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "factory-sync-"));
  pkg = join(dir, "pkg");
  root = join(dir, "repo");
  mkdirSync(root);
  put(pkg, "package.json", '{"name": "@o/factory", "version": "1.2.3"}');
  put(pkg, "bin/lunamill.js", "");
  put(pkg, "skills/lunamill-build/SKILL.md", "work\n");
  put(pkg, "agents/lunamill-reader.md", "reader\n");
  put(pkg, "rules.md", "rules\n");
  put(pkg, "review.md", "review\n");
  put(pkg, "skills/lunamill-design/SKILL.md", "design\n");
  put(pkg, "agents/lunamill-ui-reviewer.md", "ui\n");
  put(pkg, "agents/lunamill-e2e-reviewer.md", "e2e\n");
  put(pkg, "skills/lunamill-deps/SKILL.md", "deps\n");
  put(pkg, "agents/lunamill-credentials-reader.md", "credentials\n");
  put(pkg, "approval-policies/credentials/find.mts", "find\n");
});

type Called = {
  uses: string;
  with: Record<string, unknown>;
  secrets: Record<string, string>;
};
type FactoryFile = {
  "run-name": string;
  on: { push: { branches: string[] }; schedule: { cron: string }[] };
  permissions: Record<string, string>;
  jobs: { lunamill: Called };
};
type ReviewFile = {
  permissions: Record<string, string>;
  jobs: { review: Called };
};

/** The two workflow files a sync wrote, read as YAML. */
const factoryFile = (text = read(LUNAMILL_FILE)) => parse(text!) as FactoryFile;
const reviewFile = (text = read(REVIEW_FILE)) => parse(text!) as ReviewFile;
/** The parts that are on, as lunamill.yml passes them. */
const partsIn = () =>
  String(factoryFile().jobs.lunamill.with.parts).split(" ").filter(Boolean);
/** What lunamill.yml passes that sets a session's minutes or its job's
 * limit. */
const minutesIn = () =>
  Object.fromEntries(
    Object.entries(factoryFile().jobs.lunamill.with).filter(([key]) =>
      /-(minutes|limit)$/.test(key),
    ),
  );
const HOME = "lunamill-ai/lunamill/.github/workflows";

const SITE = { site: { start: "npm start", url: "http://localhost:$PORT" } };
const DESIGN = ".claude/skills/lunamill-design/SKILL.md";
const UI = ".claude/agents/lunamill-ui-reviewer.md";
const E2E = ".claude/agents/lunamill-e2e-reviewer.md";
const END_TO_END = { commands: { "end-to-end": "npx e2e $FILE" } };
const DEPENDABOT = ".github/dependabot.yml";
const DEPS = ".claude/skills/lunamill-deps/SKILL.md";
const BOARD = { tickets: { board: 3, columns: LUNAMILL_COLUMNS } };

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("lunamill sync", () => {
  it("writes the copies, the hook entries, the import line, and the lock", async () => {
    expect((await sync()).code).toBe(0);

    expect(read(".claude/skills/lunamill-build/SKILL.md")).toBe("work\n");
    expect(read(".claude/agents/lunamill-reader.md")).toBe("reader\n");
    expect(read(".lunamill/rules.md")).toBe("rules\n");
    expect(read(".github/lunamill-review.md")).toBe("review\n");
    expect(read("CLAUDE.md")).toBe("@.lunamill/rules.md\n");

    const hooks = JSON.parse(read(".claude/settings.json")!).hooks;
    expect(Object.keys(hooks)).toEqual([
      "SessionStart",
      "PreToolUse",
      "PermissionRequest",
      "SubagentStart",
      "SubagentStop",
      "SessionEnd",
    ]);
    expect(hooks.PreToolUse).toEqual([
      expect.objectContaining({
        matcher: "Bash",
        hooks: [
          expect.objectContaining({
            command: `command -v lunamill >/dev/null 2>&1 || { echo "lunamill is not installed on this machine. Install it once: curl -fsSL https://github.com/lunamill-ai/lunamill/releases/latest/download/install.sh | sh" >&2; exit 2; }; lunamill guard`,
          }),
        ],
      }),
      expect.objectContaining({ matcher: "Read|Grep|Glob" }),
      expect.objectContaining({ matcher: "Agent|Task" }),
    ]);

    expect(hooks.PermissionRequest).toEqual([
      expect.objectContaining({
        matcher: "Write|Edit|MultiEdit",
        hooks: [
          expect.objectContaining({
            command: `command -v lunamill >/dev/null 2>&1 || exit 0; lunamill guard permission`,
          }),
        ],
      }),
    ]);

    const lock = read(".lunamill/config.lock")!;
    expect(lock).toContain("version: 1.2.3");
    expect(lock).toContain("  - .claude/skills/lunamill-build/SKILL.md");
  });

  it.each([
    ["no part on", {}],
    [
      "every part on",
      { ...FULL, "pr-review": true, builds: { trigger: "github-action" } },
    ],
  ])("writes both workflow files, and locks them, with %s", async (_, raw) => {
    const r = await sync([], settings(raw));

    expect(r.code).toBe(0);
    expect(r.out).toContain(`wrote ${LUNAMILL_FILE}`);
    expect(r.out).toContain(`wrote ${REVIEW_FILE}`);
    expect(Object.keys(factoryFile().jobs)).toEqual(["lunamill"]);
    expect(Object.keys(reviewFile().jobs)).toEqual(["review"]);
    const lock = read(".lunamill/config.lock")!;
    expect(lock).toContain(`  - ${LUNAMILL_FILE}`);
    expect(lock).toContain(`  - ${REVIEW_FILE}`);
  });

  it("writes nothing else under .github/ but the review's instructions", async () => {
    await sync([], settings());

    const { files } = parse(read(".lunamill/config.lock")!) as {
      files: string[];
    };
    expect(files.filter((path) => path.startsWith(".github/"))).toEqual([
      ".github/lunamill-review.md",
      LUNAMILL_FILE,
      REVIEW_FILE,
    ]);
    expect(existsSync(join(root, ".github/actions"))).toBe(false);
  });

  it("calls Lunamill's workflows at the package's version", async () => {
    await sync();

    expect(factoryFile().jobs.lunamill.uses).toBe(`${HOME}/run.yml@v1.2.3`);
    expect(reviewFile().jobs.review.uses).toBe(`${HOME}/review.yml@v1.2.3`);
  });

  it("calls the copies in the same commit where the repository is the package itself", async () => {
    root = pkg;
    await sync();

    expect(factoryFile().jobs.lunamill.uses).toBe(
      "./.github/workflows/run.yml",
    );
    expect(reviewFile().jobs.review.uses).toBe(
      "./.github/workflows/review.yml",
    );
  });

  it("writes the design skill, and locks it, only where there is a site", async () => {
    expect((await sync([], settings())).code).toBe(0);
    expect(read(DESIGN)).toBeNull();
    expect(read(".lunamill/config.lock")).not.toContain(DESIGN);

    expect((await sync([], settings(SITE))).code).toBe(0);
    expect(read(DESIGN)).toBe("design\n");
    expect(read(".lunamill/config.lock")).toContain(`  - ${DESIGN}`);
  });

  it("writes the UI reviewer, and locks it, only where there is a site", async () => {
    expect((await sync([], settings())).code).toBe(0);
    expect(read(UI)).toBeNull();
    expect(read(".lunamill/config.lock")).not.toContain(UI);

    expect((await sync([], settings(SITE))).code).toBe(0);
    expect(read(UI)).toBe("ui\n");
    expect(read(".lunamill/config.lock")).toContain(`  - ${UI}`);
  });

  it("writes the credentials policy's rule and reader only while the policy is on", async () => {
    const RULE = ".lunamill/approval-policies/credentials/find.mts";
    const READER = ".claude/agents/lunamill-credentials-reader.md";
    const { merge: _, ...on } = settings();
    expect((await sync([], on)).code).toBe(0);
    expect([read(RULE), read(READER)]).toEqual(["find\n", "credentials\n"]);
    expect(read(".lunamill/config.lock")).toContain(`  - ${RULE}`);

    expect((await sync([], settings())).code).toBe(0);
    expect([read(RULE), read(READER)]).toEqual([null, null]);
  });

  it("writes the end-to-end reviewer, and locks it, only where commands.end-to-end is set", async () => {
    expect((await sync([], settings())).code).toBe(0);
    expect(read(E2E)).toBeNull();
    expect(read(".lunamill/config.lock")).not.toContain(E2E);

    expect((await sync([], settings(END_TO_END))).code).toBe(0);
    expect(read(E2E)).toBe("e2e\n");
    expect(read(".lunamill/config.lock")).toContain(`  - ${E2E}`);
  });

  it("removes the end-to-end reviewer when commands.end-to-end is taken out, and the check then passes", async () => {
    await sync([], settings(END_TO_END));
    expect(read(E2E)).toBe("e2e\n");

    const r = await sync([], settings());

    expect(read(E2E)).toBeNull();
    expect(r.out).toContain(`deleted ${E2E}`);
    expect((await sync(["--check"], settings())).code).toBe(0);
  });

  it("fails the check, naming the end-to-end reviewer, while one a sync wrote is still there with commands.end-to-end not set", async () => {
    await sync([], settings(END_TO_END));

    const r = await sync(["--check"], settings());

    expect(r.code).toBe(1);
    expect(r.err).toContain(`  ${E2E}`);
    expect(read(E2E)).toBe("e2e\n");
  });

  it("fails the check, naming the end-to-end reviewer, while commands.end-to-end is set and no sync has written it", async () => {
    await sync([], settings());

    const r = await sync(["--check"], settings(END_TO_END));

    expect(r.code).toBe(1);
    expect(r.err).toContain(`  ${E2E}`);
    expect(read(E2E)).toBeNull();
  });

  it("writes the deps skill, and turns the dependabot part on, only where Dependabot is set up", async () => {
    expect((await sync([], settings())).code).toBe(0);
    expect(read(DEPS)).toBeNull();
    expect(partsIn()).toEqual([]);

    put(root, DEPENDABOT, "version: 1\n");
    expect((await sync([], settings())).code).toBe(0);
    expect(read(DEPS)).toBe("deps\n");
    expect(read(".lunamill/config.lock")).toContain(`  - ${DEPS}`);
    expect(partsIn()).toEqual(["dependabot"]);
  });

  it("removes the deps skill, and turns the part off, when Dependabot is taken out, and the check then passes", async () => {
    put(root, DEPENDABOT, "version: 1\n");
    await sync([], settings());
    rmSync(join(root, DEPENDABOT));

    const r = await sync([], settings());

    expect(read(DEPS)).toBeNull();
    expect(r.out).toContain(`deleted ${DEPS}`);
    expect(partsIn()).toEqual([]);
    expect((await sync(["--check"], settings())).code).toBe(0);
  });

  it("removes the design skill when the site is taken out", async () => {
    await sync([], settings(SITE));
    expect(read(DESIGN)).toBe("design\n");

    expect((await sync([], settings())).code).toBe(0);
    expect(read(DESIGN)).toBeNull();
  });

  describe("in a repository a release that copied the workflows synced", () => {
    const COPIED = [
      ".github/workflows/factory-board-sync.yml",
      ".github/workflows/lunamill-build.yml",
      ".github/workflows/lunamill-check.yml",
      ".github/workflows/factory-claude-review.yml",
      ".github/workflows/factory-conflicts.yml",
      ".github/workflows/lunamill-deps-auto-merge.yml",
      ".github/workflows/lunamill-deps.yml",
      ".github/workflows/factory-merge-policy.yml",
      ".github/workflows/lunamill-poller.yml",
      ".github/workflows/factory-review-verdict.yml",
      ".github/actions/factory-agent/action.yml",
    ];
    // That release wrote a file at lunamill-review.yml's path too.
    beforeEach(() => {
      const locked = [...COPIED, REVIEW_FILE];
      for (const path of locked) put(root, path, "copied\n");
      put(
        root,
        ".lunamill/config.lock",
        ["version: 1.0.0", "files:", ...locked.map((p) => `  - ${p}`), ""].join(
          "\n",
        ),
      );
    });

    it("deletes each copied workflow, and the agent action, that its lock lists", async () => {
      const r = await sync();

      for (const path of COPIED) {
        expect(r.out).toContain(`deleted ${path}`);
        expect(read(path)).toBeNull();
      }
      expect((await sync(["--check"])).code).toBe(0);
    });

    it("overwrites lunamill-review.yml, which that lock also lists", async () => {
      const r = await sync();

      expect(r.out).toContain(`wrote ${REVIEW_FILE}`);
      expect(r.out).not.toContain(`deleted ${REVIEW_FILE}`);
      expect(reviewFile().jobs.review.uses).toBe(`${HOME}/review.yml@v1.2.3`);
    });
  });

  it("changes nothing when run again", async () => {
    await sync();
    const again = await sync();

    expect(again.code).toBe(0);
    expect(again.out).toEqual([]);
    expect((await sync(["--check"])).code).toBe(0);
  });

  it("turns off the lines that name an AI in a commit and a pull request", async () => {
    await sync();

    expect(JSON.parse(read(".claude/settings.json")!).attribution).toEqual({
      commit: "",
      pr: "",
      sessionUrl: false,
    });
  });

  it("leaves a repository's own attribution setting as it is", async () => {
    const own = { commit: "Built with help", pr: "" };
    put(root, ".claude/settings.json", JSON.stringify({ attribution: own }));

    await sync();

    expect(JSON.parse(read(".claude/settings.json")!).attribution).toEqual(own);
  });

  it("keeps an entry in .claude/settings.json that is not Lunamill's, in place", async () => {
    const own = { type: "command", command: "echo own", timeout: 5 };
    put(
      root,
      ".claude/settings.json",
      JSON.stringify({
        model: "x",
        hooks: {
          PreToolUse: [
            { matcher: "Edit", hooks: [own] },
            {
              matcher: "Bash",
              hooks: [
                {
                  type: "command",
                  command: "node old/bin/lunamill.js guard",
                },
              ],
            },
          ],
        },
      }),
    );

    await sync();

    const written = JSON.parse(read(".claude/settings.json")!);
    expect(written.model).toBe("x");
    expect(written.hooks.PreToolUse).toHaveLength(4);
    expect(written.hooks.PreToolUse[0]).toEqual({
      matcher: "Edit",
      hooks: [own],
    });
    expect(written.hooks.PreToolUse[1].hooks[0].command).toMatch(
      /; lunamill guard$/,
    );
  });

  it("adds the import line to a CLAUDE.md without it, and leaves the rest", async () => {
    put(root, "CLAUDE.md", "# Ours\n\nSome rules.\n");

    await sync();

    expect(read("CLAUDE.md")).toBe(
      "# Ours\n\nSome rules.\n\n@.lunamill/rules.md\n",
    );
  });

  it("deletes a file the lock lists that the package no longer has", async () => {
    put(pkg, "agents/lunamill-gone.md", "gone\n");
    await sync();
    expect(read(".claude/agents/lunamill-gone.md")).toBe("gone\n");
    put(root, "keep.md", "mine\n");

    rmSync(join(pkg, "agents/lunamill-gone.md"));
    const r = await sync();

    expect(r.out).toContain("deleted .claude/agents/lunamill-gone.md");
    expect(read(".claude/agents/lunamill-gone.md")).toBeNull();
    expect(read("keep.md")).toBe("mine\n");
  });

  it.each([
    ["review", "pr-review is written", { "pr-review": true }],
    ["board", "tickets.board is set", BOARD],
    [
      "auto-merge",
      "merge.automatic.allow lists a file",
      { merge: { automatic: { allow: ["docs/**"] } } },
    ],
    [
      "poller",
      "builds.trigger is github-action",
      { ...BOARD, builds: { trigger: "github-action" } },
    ],
  ])(
    "turns the %s part on only while %s, and changes nothing in lunamill-review.yml",
    async (part, _, raw) => {
      await sync([], settings());
      expect(partsIn()).not.toContain(part);
      const review = read(REVIEW_FILE);

      await sync([], settings(raw));
      expect(partsIn()).toContain(part);
      expect(read(REVIEW_FILE)).toBe(review);

      await sync([], settings());
      expect(partsIn()).not.toContain(part);
    },
  );

  it("passes every part that is on, in the order Lunamill's workflows list them", async () => {
    put(root, DEPENDABOT, "version: 1\n");
    await sync(
      [],
      settings({
        builds: { trigger: "github-action" },
        merge: { automatic: { allow: ["docs/**"] } },
        ...BOARD,
        "pr-review": true,
      }),
    );

    expect(partsIn()).toEqual([
      "review",
      "board",
      "auto-merge",
      "poller",
      "dependabot",
    ]);
  });

  it("schedules the poller only with the github-action trigger, and takes its line out once the trigger changes", async () => {
    const crons = () => factoryFile().on.schedule.map((s) => s.cron);
    await sync([], settings(BOARD));
    expect(crons()).toHaveLength(3);

    await sync(
      [],
      settings({ ...BOARD, builds: { trigger: "github-action" } }),
    );
    expect(crons()).toHaveLength(4);

    await sync([], settings({ ...BOARD, builds: { trigger: "own-server" } }));
    expect(crons()).toHaveLength(3);
  });

  it.each([
    [undefined, "*/5 * * * *"],
    [10, "*/10 * * * *"],
    [15, "*/15 * * * *"],
    [30, "*/30 * * * *"],
    [60, "0 * * * *"],
  ])(
    "schedules the poller for builds.poll-minutes %s",
    async (minutes, cron) => {
      await sync(
        [],
        settings({
          ...BOARD,
          builds: { trigger: "github-action", "poll-minutes": minutes },
        }),
      );

      expect(factoryFile().on.schedule.at(-1)).toEqual({ cron });
    },
  );

  describe("the override's name in lunamill.yml", () => {
    const named = (name: string) =>
      settings({
        "code-host": { ...CODE_HOST, labels: { "verdict-override": name } },
      });

    it("passes the name code-host.labels gives it", async () => {
      await sync([], named("owner's pass"));

      expect(factoryFile().jobs.lunamill.with["override-label"]).toBe(
        "owner's pass",
      );
    });

    it("passes none with the default, which Lunamill's workflow has", async () => {
      await sync([], settings());

      expect(factoryFile().jobs.lunamill.with).not.toHaveProperty(
        "override-label",
      );
    });

    it("fails the check, naming the file, while it passes another", async () => {
      await sync([], settings());

      const r = await sync(["--check"], named("owner-pass"));

      expect(r.code).toBe(1);
      expect(r.err).toContain(`  ${LUNAMILL_FILE}`);
      expect(r.err).not.toContain(`  ${REVIEW_FILE}`);
    });
  });
});

describe("Lunamill's core", () => {
  // What lunamill's own steps call is written to every repository,
  // whatever its settings and files. Anything else is written only when a
  // setting or a file turns it on.
  const CORE = [
    ".claude/skills/lunamill-refine/SKILL.md",
    ".claude/skills/lunamill-build/SKILL.md",
    ".claude/skills/lunamill-address-review/SKILL.md",
    ".claude/skills/lunamill-resolve-conflicts/SKILL.md",
    ".claude/skills/lunamill-diagnose/SKILL.md",
    ".claude/skills/lunamill-mutate/SKILL.md",
    ".claude/skills/lunamill-trace/SKILL.md",
    ".claude/agents/lunamill-ticket-readiness.md",
    ".claude/agents/lunamill-ticket-reader.md",
    ".claude/agents/lunamill-test-reviewer.md",
  ];

  it("is written from the real package to a repository with no settings and no files", async () => {
    const written = [
      ...(
        await plan(PACKAGE, root, await resolved(settings()), "main")
      ).write.keys(),
    ];
    expect(CORE.filter((path) => !written.includes(path))).toEqual([]);
  });
  it("gives the trace skill the change types to read and the pull request to post on", async () => {
    const trace = (
      await plan(PACKAGE, root, await resolved(settings()), "main")
    ).write.get(".claude/skills/lunamill-trace/SKILL.md");
    expect(trace).toContain(".lunamill/change-types.md");
    expect(trace).toContain("lunamill pr comment");
    expect(
      (await plan(PACKAGE, root, await resolved(settings()), "main")).write.get(
        ".lunamill/rules.md",
      ),
    ).toContain("`lunamill-trace` skill");
  });
});

describe("lunamill sync: settings with an old name", () => {
  it("says where each old name moved, and writes no file", async () => {
    const r = await sync([], {
      version: 1,
      repository: "o/r",
      "code-host": CODE_HOST,
      "session-minutes": { build: 300 },
      rules: { "review-rounds": 3 },
    });

    expect(r.code).toBe(1);
    expect(r.err.join("\n").split("\n")).toEqual([
      ".lunamill/config.yaml: session-minutes: moved to cloud.max-minutes",
      ".lunamill/config.yaml: rules.review-rounds: moved to pr-review.rounds",
    ]);
    expect(readdirSync(root)).toEqual([]);
  });
});

describe("lunamill sync: how long each session may run", () => {
  it("passes no minutes with the defaults, which Lunamill's workflow has", async () => {
    await sync([], settings());

    expect(minutesIn()).toEqual({});
  });

  it.each(["build", "conflicts", "review", "dependencies"])(
    "passes the minutes the settings give %s, and 10 more for its job",
    async (kind) => {
      await sync([], settings({ cloud: { "max-minutes": { [kind]: 400 } } }));

      expect(minutesIn()).toEqual({
        [`${kind}-minutes`]: 400,
        [`${kind}-limit`]: 410,
      });
    },
  );

  it("fails the check, naming the file, when the setting changed and sync did not run", async () => {
    await sync([], settings());

    const r = await sync(
      ["--check"],
      settings({ cloud: { "max-minutes": { review: 20 } } }),
    );

    expect(r.code).toBe(1);
    expect(r.err).toContain(`  ${LUNAMILL_FILE}`);
    expect(r.err).not.toContain(`  ${REVIEW_FILE}`);
  });
});

describe("lunamill sync: the numbers the rules use", () => {
  const RULES = [
    "A change is small when it changes under about 30 lines outside tests.",
    "After two rounds, whatever is still in dispute goes to the user.",
    "",
  ].join("\n");
  const REVIEW = [
    "## 6. Two rounds, then escalate",
    "",
    "Handle **at most two",
    "rounds**. When the third review arrives:",
    "",
  ].join("\n");
  const RULES_COPY = ".lunamill/rules.md";
  const REVIEW_COPY = ".claude/skills/lunamill-address-review/SKILL.md";
  beforeEach(() => {
    put(pkg, "rules.md", RULES);
    put(pkg, "skills/lunamill-address-review/SKILL.md", REVIEW);
  });

  it("writes the copies word for word with the defaults", async () => {
    await sync([], settings());
    expect(read(RULES_COPY)).toBe(RULES);
    expect(read(REVIEW_COPY)).toBe(REVIEW);
  });

  it("writes the small-change number into the rules", async () => {
    await sync([], settings({ rules: { "small-change-lines": 45 } }));
    expect(read(RULES_COPY)).toContain("under about 45 lines outside tests");
    expect(read(REVIEW_COPY)).toBe(REVIEW);
  });

  it("writes the review's rounds into the rules and the review skill, numbering the next review", async () => {
    await sync([], settings({ "pr-review": { rounds: 3 } }));
    expect(read(RULES_COPY)).toContain("After three rounds, whatever");
    expect(read(REVIEW_COPY)).toBe(
      [
        "## 6. Three rounds, then escalate",
        "",
        "Handle **at most three",
        "rounds**. When the fourth review arrives:",
        "",
      ].join("\n"),
    );
  });

  it("writes one round as one, and a count past ten in digits", async () => {
    await sync([], settings({ "pr-review": { rounds: 1 } }));
    expect(read(REVIEW_COPY)).toContain("## 6. One round, then escalate");
    expect(read(REVIEW_COPY)).toContain(
      "at most one\nround**. When the second review arrives",
    );
    await sync([], settings({ "pr-review": { rounds: 12 } }));
    expect(read(RULES_COPY)).toContain("After 12 rounds, whatever");
    expect(read(REVIEW_COPY)).toContain("When the 13th review arrives");
  });

  it("stops, naming the review skill, when the rounds are set and its heading is gone", async () => {
    put(pkg, "skills/lunamill-address-review/SKILL.md", "review\n");
    await expect(
      sync([], settings({ "pr-review": { rounds: 3 } })),
    ).rejects.toThrow(
      "skills/lunamill-address-review/SKILL.md: expected one match",
    );
  });

  it("stops, naming the file, when a number is set and its phrase is gone", async () => {
    put(pkg, "rules.md", "rules\n");
    await expect(
      sync([], settings({ rules: { "small-change-lines": 45 } })),
    ).rejects.toThrow("rules.md: expected one match");
  });

  it("fails the check, naming both copies, when the rounds changed and sync did not run", async () => {
    await sync([], settings());
    const r = await sync(["--check"], settings({ "pr-review": { rounds: 3 } }));
    expect(r.code).toBe(1);
    expect(r.err).toContain(`  ${RULES_COPY}`);
    expect(r.err).toContain(`  ${REVIEW_COPY}`);
  });

  it("finds every phrase in the real package's rules and review skill", async () => {
    const written = (
      await plan(
        PACKAGE,
        root,
        await resolved(
          settings({
            rules: { "small-change-lines": 45 },
            "pr-review": { rounds: 3 },
          }),
        ),
        "main",
      )
    ).write;
    expect(written.get(RULES_COPY)).toContain("under about 45 lines");
    expect(written.get(RULES_COPY)).toContain("After three rounds");
    expect(written.get(REVIEW_COPY)).toContain("Three rounds, then escalate");
    expect(written.get(REVIEW_COPY)).toContain(
      "When the fourth review arrives",
    );
  });
});

describe("lunamill sync: the default branch in the push trigger", () => {
  const pushBranches = () => factoryFile().on.push.branches;

  it("writes the default branch's name into lunamill.yml's push trigger", async () => {
    expect((await sync([], settings(), "develop")).code).toBe(0);

    expect(pushBranches()).toEqual(["develop"]);
  });

  it("fails the check, naming the one file that holds it, when the default branch differs", async () => {
    await sync([], settings(), "main");

    const r = await sync(["--check"], settings(), "develop");

    expect(r.code).toBe(1);
    expect(r.err).toEqual([
      "✗ 1 of Lunamill's files doesn't match the config:",
      `  ${LUNAMILL_FILE}`,
      "Run lunamill sync and commit what it writes.",
    ]);
  });

  it("writes nothing, prints the lookup's line, and exits 1 when it cannot tell the default branch", async () => {
    const r = await sync([], settings(), null);

    expect(r.code).toBe(1);
    expect(r.err).toEqual([NO_REMOTE]);
    expect(r.out).toEqual([]);
    expect(read(LUNAMILL_FILE)).toBeNull();
    expect(read("CLAUDE.md")).toBeNull();
  });

  it("fails the check the same way when it cannot tell the default branch", async () => {
    await sync();

    const r = await sync(["--check"], settings(), null);

    expect(r.code).toBe(1);
    expect(r.err).toEqual([NO_REMOTE]);
  });

  it("quotes a name that YAML would not read as plain text", async () => {
    await sync([], settings(), "feat#1");

    expect(pushBranches()).toEqual(["feat#1"]);
  });

  it("writes a name with a slash in it as it is", async () => {
    await sync([], settings(), "release/2.x");

    expect(read(LUNAMILL_FILE)).toContain("    branches: [release/2.x]\n");
  });
});

describe("lunamill sync --check", () => {
  it("exits 1 naming the copy that differs by one character, and writes nothing", async () => {
    await sync();
    put(root, ".lunamill/rules.md", "rulez\n");

    const r = await sync(["--check"]);

    expect(r.code).toBe(1);
    expect(r.err).toEqual([
      "✗ 1 of Lunamill's files doesn't match the config:",
      "  .lunamill/rules.md",
      "Run lunamill sync and commit what it writes.",
    ]);
    expect(read(".lunamill/rules.md")).toBe("rulez\n");
  });

  it("says the files match when the check passes", async () => {
    await sync();

    const r = await sync(["--check"]);

    expect(r.code).toBe(0);
    expect(r.out).toEqual(["✓ Lunamill's files match the config."]);
  });

  it("says nothing changed when a person's sync writes nothing", async () => {
    await sync();

    const again = await sync([], settings(FULL), "main", { announce: true });

    expect(again.out.at(-1)).toBe(
      "Lunamill's files already match the config. Nothing changed.",
    );
  });

  it("says nothing of it unless asked to, as init and the preset commands run it", async () => {
    await sync();

    expect((await sync()).out).not.toContain(
      "Lunamill's files already match the config. Nothing changed.",
    );
  });

  it("exits 1 naming each workflow file that differs from what the settings write", async () => {
    await sync();
    put(root, LUNAMILL_FILE, "changed\n");
    put(root, REVIEW_FILE, "changed\n");

    const r = await sync(["--check"]);

    expect(r.code).toBe(1);
    expect(r.err).toEqual([
      "✗ 2 of Lunamill's files don't match the config:",
      `  ${LUNAMILL_FILE}`,
      `  ${REVIEW_FILE}`,
      "Run lunamill sync and commit what it writes.",
    ]);
  });

  it("exits 1 naming lunamill.yml, and not lunamill-review.yml, when a part was turned on and sync did not run", async () => {
    await sync();
    put(root, DEPENDABOT, "version: 1\n");

    const r = await sync(["--check"]);

    expect(r.code).toBe(1);
    expect(r.err).toContain(`  ${LUNAMILL_FILE}`);
    expect(r.err).not.toContain(`  ${REVIEW_FILE}`);
  });

  it("exits 1 naming both workflow files when Lunamill's version changed and sync did not run", async () => {
    await sync();
    put(pkg, "package.json", '{"name": "@o/factory", "version": "1.3.0"}');

    const r = await sync(["--check"]);

    expect(r.code).toBe(1);
    expect(r.err).toEqual([
      "✗ 3 of Lunamill's files don't match the config:",
      `  ${LUNAMILL_FILE}`,
      `  ${REVIEW_FILE}`,
      "  .lunamill/config.lock",
      "Run lunamill sync and commit what it writes.",
    ]);
  });

  it("exits 1 before a sync and 0 after it", async () => {
    expect((await sync(["--check"])).code).toBe(1);
    await sync();
    expect((await sync(["--check"])).code).toBe(0);
  });
});

describe("launcherPath", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "factory-launcher-path-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("points at the package's own folder when it sits inside the repository", () => {
    mkdirSync(join(dir, "packages/factory"), { recursive: true });
    expect(launcherPath(join(dir, "packages/factory"), dir)).toBe(
      "packages/factory/bin/lunamill.js",
    );
  });

  it("points at the root's own launcher when the repository is the package itself", () => {
    expect(launcherPath(dir, dir)).toBe("bin/lunamill.js");
  });

  it("follows a workspace link to the package's folder inside the repository", () => {
    mkdirSync(join(dir, "packages/factory"), { recursive: true });
    mkdirSync(join(dir, "node_modules/@o"), { recursive: true });
    symlinkSync(
      join(dir, "packages/factory"),
      join(dir, "node_modules/@o/factory"),
    );
    expect(launcherPath(join(dir, "node_modules/@o/factory"), dir)).toBe(
      "packages/factory/bin/lunamill.js",
    );
  });

  it("is the machine's factory when the package is outside the repository", () => {
    const pkg = mkdtempSync(join(tmpdir(), "factory-elsewhere-"));
    try {
      expect(launcherPath(pkg, dir)).toBeNull();
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
  });
});

describe("factoryHooks", () => {
  const MISSING =
    "lunamill is not installed on this machine. Install it once: curl -fsSL https://github.com/lunamill-ai/lunamill/releases/latest/download/install.sh | sh";
  const commands = (launcher: string | null) =>
    factoryHooks(launcher).map(
      ([event, group]) => `${event}: ${group.hooks[0].command}`,
    );
  /** What the hook when a session ends runs before lunamill: it reads its
   * input, and hands it on. */
  const ENDED = `input=$(cat); printf '%s' "$input" | nohup`;
  /** What the hook on the credentials file runs before the guard: nothing
   * more is started for a call whose input does not name the file. */
  const NAMED =
    'input=$(cat); case "$input" in *lunamill/credentials*) ;; *) exit 0 ;; esac; printf \'%s\' "$input" |';
  /** The same for an agent: nothing is started for one with nothing to do
   * with a ticket. */
  const TIED =
    'input=$(cat); case "$input" in *lunamill-ticket*) ;; *) exit 0 ;; esac; printf \'%s\' "$input" |';

  it("runs the machine's factory, and stops a command or a file read where there is none", () => {
    const installed = `command -v lunamill >/dev/null 2>&1 || { echo "${MISSING}" >&2; exit 2; };`;
    expect(commands(null)).toEqual([
      `SessionStart: command -v lunamill >/dev/null 2>&1 || { echo "${MISSING}"; exit 0; }; lunamill session-start`,
      `PreToolUse: ${installed} lunamill guard`,
      `PreToolUse: ${installed} ${NAMED} lunamill guard credentials`,
      `PreToolUse: ${installed} ${TIED} lunamill guard agent`,
      "PermissionRequest: command -v lunamill >/dev/null 2>&1 || exit 0; lunamill guard permission",
      "SubagentStart: lunamill reviewers start 2>/dev/null || true",
      "SubagentStop: lunamill reviewers stop 2>/dev/null || true",
      `SessionEnd: command -v lunamill >/dev/null 2>&1 || exit 0; ${ENDED} lunamill session-end >/dev/null 2>&1 &`,
    ]);
  });

  it("runs the launcher by its path where the package is in the repository", () => {
    expect(commands("bin/lunamill.js")).toEqual([
      'SessionStart: node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js session-start',
      'PreToolUse: node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js guard',
      `PreToolUse: ${NAMED} node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js guard credentials`,
      `PreToolUse: ${TIED} node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js guard agent`,
      'PermissionRequest: node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js guard permission',
      'SubagentStart: node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js reviewers start 2>/dev/null || true',
      'SubagentStop: node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js reviewers stop 2>/dev/null || true',
      `SessionEnd: ${ENDED} node "$CLAUDE_PROJECT_DIR"/bin/lunamill.js session-end >/dev/null 2>&1 &`,
    ]);
  });

  describe("the hook when a session ends, run by sh", () => {
    const [, group] = factoryHooks(null).find(
      ([event]) => event === "SessionEnd",
    ) ?? [null, { hooks: [{ command: "exit 99" }] }];
    let box = "";
    afterEach(() => rmSync(box, { recursive: true, force: true }));

    it("starts lunamill session-end with its input in the background, and returns before it is done", async () => {
      box = mkdtempSync(join(tmpdir(), "factory-end-"));
      const got = join(box, "got");
      const go = join(box, "go");
      // This lunamill waits, for 5 seconds at most, until the test lets it go.
      writeFileSync(
        join(box, "lunamill"),
        `#!/bin/sh\nn=0\nwhile [ ! -e "${go}" ] && [ $n -lt 100 ]; do sleep 0.05; n=$((n+1)); done\n{ echo "$@"; cat; } > "${got}.tmp"\nmv "${got}.tmp" "${got}"\n`,
        { mode: 0o755 },
      );
      const input = '{"session_id":"s1","transcript_path":"/p/s1.jsonl"}';
      const r = spawnSync("/bin/sh", ["-c", group.hooks[0]!.command], {
        input,
        env: { ...process.env, PATH: `${box}:${process.env.PATH}` },
        encoding: "utf8",
        timeout: 3000,
      });
      expect([r.status, r.stdout, r.stderr]).toEqual([0, "", ""]);
      expect(existsSync(got)).toBe(false);

      writeFileSync(go, "");
      await vi.waitFor(() => expect(existsSync(got)).toBe(true), {
        timeout: 5000,
      });
      expect(readFileSync(got, "utf8")).toBe(`session-end\n${input}`);
    });

    it("does nothing, and says nothing, where lunamill is not installed", () => {
      const r = spawnSync("/bin/sh", ["-c", group.hooks[0]!.command], {
        input: "{}",
        env: { ...process.env, PATH: "/nowhere" },
        encoding: "utf8",
      });
      expect([r.status, r.stdout, r.stderr]).toEqual([0, "", ""]);
    });
  });

  describe("the hook on what starts an agent, run by sh", () => {
    const [, group] = factoryHooks(null).find(
      ([, g]) => g.matcher === "Agent|Task",
    ) ?? [null, { hooks: [{ command: "exit 99" }] }];
    let box = "";
    afterEach(() => rmSync(box, { recursive: true, force: true }));

    it.each([
      ["a reader", "lunamill-ticket-reader", "Refine it.", true],
      ["one tied to a ticket", "Explore", "lunamill-ticket: 51\nLook.", true],
      ["any other", "Explore", "Look.", false],
    ])(
      "hands the guard the input of %s, or starts nothing",
      (_what, subagent_type, prompt, starts) => {
        box = mkdtempSync(join(tmpdir(), "factory-agent-"));
        const got = join(box, "got");
        writeFileSync(
          join(box, "lunamill"),
          `#!/bin/sh\n{ echo "$*"; cat; } > "${got}"\nexit 2\n`,
          { mode: 0o755 },
        );
        const input = JSON.stringify({ tool_input: { subagent_type, prompt } });
        const r = spawnSync("/bin/sh", ["-c", group.hooks[0]!.command], {
          input,
          encoding: "utf8",
          env: { PATH: `${box}:${process.env.PATH}` },
        });
        expect([
          r.status,
          existsSync(got) ? readFileSync(got, "utf8") : null,
        ]).toEqual(starts ? [2, `guard agent\n${input}`] : [0, null]);
      },
    );
  });

  describe("the hook on the credentials file, run by sh", () => {
    const [, group] = factoryHooks(null).find(
      ([, g]) => g.matcher === "Read|Grep|Glob",
    ) ?? [null, { hooks: [{ command: "exit 99" }] }];
    const FILE = "/home/dana/.config/lunamill/credentials.yaml";
    let box = "";
    afterEach(() => rmSync(box, { recursive: true, force: true }));

    /** The command run on a hook's input. With `installed`, the `lunamill`
     * on the PATH notes that it was started, then runs the real one. */
    const run = (
      tool_name: string,
      tool_input: Record<string, string>,
      installed = true,
    ) => {
      box = mkdtempSync(join(tmpdir(), "factory-hook-"));
      const started = join(box, "started");
      if (installed)
        writeFileSync(
          join(box, "lunamill"),
          `#!/bin/sh\necho "$*" >> "${started}"\nexec "${process.execPath}" "${join(import.meta.dirname, "..", "bin", "lunamill.js")}" "$@"\n`,
          { mode: 0o755 },
        );
      const r = spawnSync("/bin/sh", ["-c", group.hooks[0]!.command], {
        input: JSON.stringify({ tool_name, tool_input }),
        encoding: "utf8",
        env: { PATH: installed ? `${box}:${process.env.PATH}` : box },
      });
      return {
        status: r.status,
        stderr: r.stderr.trim(),
        started: existsSync(started)
          ? readFileSync(started, "utf8").trim().split("\n")
          : [],
      };
    };

    it("reaches the guard, which refuses the call, when the input opens the file", () => {
      expect(run("Read", { file_path: FILE })).toEqual({
        status: 2,
        stderr:
          "Lunamill's credentials file is not for sessions to read. Its commands read it themselves: run the Lunamill command you need, such as lunamill ticket view.",
        started: ["guard credentials"],
      });
    });

    it("starts no factory for a call that does not name the file", () => {
      expect(run("Read", { file_path: "/home/dana/site/README.md" })).toEqual({
        status: 0,
        stderr: "",
        started: [],
      });
    });

    it("reaches the guard, which lets the call through, when a search only mentions the path in its pattern", () => {
      expect(run("Grep", { pattern: FILE, path: "docs" })).toEqual({
        status: 0,
        stderr: "",
        started: ["guard credentials"],
      });
    });

    it("stops every call, saying how to install Lunamill, on a machine without it", () => {
      expect(
        run("Read", { file_path: "/home/dana/site/README.md" }, false),
      ).toEqual({ status: 2, stderr: MISSING, started: [] });
    });
  });

  it("replaces an entry an earlier release wrote, which ran a copy in node_modules", () => {
    const old = withHooks(null, "node_modules/@o/factory/bin/lunamill.js");
    const now = JSON.parse(withHooks(old, null));
    expect(now.hooks.PreToolUse).toHaveLength(3);
    expect(now.hooks.PreToolUse[0].hooks[0].command).toMatch(
      /; lunamill guard$/,
    );
    expect(hasFactoryHooks(JSON.stringify(now))).toBe(true);
    expect(withoutHooks(JSON.stringify(now))).toBe(
      `${JSON.stringify({ attribution: now.attribution }, null, 2)}\n`,
    );
  });

  it.each([null, "bin/lunamill.js", "packages/factory/bin/lunamill.js"])(
    "are all there in what sync writes for launcher %s, and not once one is gone or changed",
    (launcher) => {
      const text = withHooks(null, launcher);
      expect(hasFactoryHooks(text)).toBe(true);
      for (const [event, group] of factoryHooks(launcher)) {
        const without = JSON.parse(text);
        without.hooks[event] = without.hooks[event].filter(
          (g: { matcher?: string }) => g.matcher !== group.matcher,
        );
        expect([event, hasFactoryHooks(JSON.stringify(without))]).toEqual([
          event,
          false,
        ]);
      }
      expect(hasFactoryHooks(text.replace("guard agent", "guard commit"))).toBe(
        false,
      );
      expect(hasFactoryHooks(text.replace("Agent|Task", "Task"))).toBe(false);
    },
  );

  it("replaces the guard on the credentials file as an earlier release wrote it, and writes it once", () => {
    const earlier = {
      matcher: "Read|Grep|Glob",
      hooks: [
        {
          type: "command",
          command: `command -v lunamill >/dev/null 2>&1 || { echo "${MISSING}" >&2; exit 2; }; lunamill guard credentials`,
        },
      ],
    };
    const once = withHooks(
      JSON.stringify({ hooks: { PreToolUse: [earlier] } }),
      null,
    );
    const guards = (text: string) =>
      (JSON.parse(text).hooks.PreToolUse as (typeof earlier)[])
        .filter((g) => g.matcher === "Read|Grep|Glob")
        .map((g) => g.hooks[0]!.command);
    expect(guards(once)).toEqual([
      expect.stringMatching(/\| lunamill guard credentials$/),
    ]);
    expect(withHooks(once, null)).toBe(once);
  });

  describe("the folder other repositories are cloned into", () => {
    const WORK = "~/.local/share/lunamill/work";
    const permissions = (text: string) => JSON.parse(text).permissions;

    it("may be edited by a session, beside any other folder, listed once", () => {
      const own = JSON.stringify({
        permissions: { allow: ["Bash"], additionalDirectories: ["../docs"] },
      });
      const once = withHooks(own, null);
      expect(permissions(once)).toEqual({
        allow: ["Bash"],
        additionalDirectories: ["../docs", WORK],
      });
      expect(withHooks(once, null)).toBe(once);
      expect(permissions(withHooks(null, null))).toEqual({
        additionalDirectories: [WORK],
      });
    });

    it("is written as a formatter writes it, on one line where it fits", () => {
      expect(withHooks(null, null)).toContain(
        `    "additionalDirectories": ["${WORK}"]\n`,
      );
      const long = JSON.stringify({
        permissions: { additionalDirectories: ["../a-longer-folder"] },
      });
      expect(withHooks(long, null)).toContain(
        `    "additionalDirectories": [\n      "../a-longer-folder",\n      "${WORK}"\n    ]\n`,
      );
    });

    it("is taken out again, and nothing else with it", () => {
      const own = {
        permissions: { allow: ["Bash"], additionalDirectories: ["../docs"] },
      };
      const text = withHooks(JSON.stringify(own), null);
      expect(permissions(withoutHooks(text)!)).toEqual(own.permissions);
      const alone = withHooks(null, null);
      expect(permissions(withoutHooks(alone)!)).toBeUndefined();
    });
  });

  it("leaves a hook of the repository's own that only mentions a factory", () => {
    const own = { type: "command", command: "my-lunamill guard --all" };
    const text = JSON.stringify({ hooks: { PreToolUse: [{ hooks: [own] }] } });
    expect(hasAnyFactoryHook(text)).toBe(false);
  });
});

describe("lunamill sync: the ticket system in the workflow files", () => {
  const NAMES = ["FAKE_TICKETS_EMAIL", "FAKE_TICKETS_TOKEN"];
  /** The registry with a ticket system that reads a credential, under
   * GitHub's name so the settings take it as they stand. */
  const withCredential = {
    github: {
      ...TOOLS.tickets.github!,
      setup: { ...TOOLS.tickets.github!.setup, credential: fakeCredential },
    },
  };
  const EVERY = settings({
    ...FULL,
    "pr-review": true,
    builds: { trigger: "github-action" },
  });
  /** The text of the two workflow files, by path. */
  const workflows = async (systems?: typeof withCredential) => {
    const p = await plan(PACKAGE, root, await resolved(EVERY), "main", systems);
    return new Map(
      [LUNAMILL_FILE, REVIEW_FILE].map((path) => [path, p.write.get(path)!]),
    );
  };
  /** The one secret that carries the repository's own, by name. */
  const extra = (names: string[]) =>
    `\${{ format('{{${names.map((n, i) => `"${n}":{${i}}`).join(",")}}}', ${names.map((n) => `toJSON(secrets.${n})`).join(", ")}) }}`;

  it("names a build's run by the ticket as GitHub writes it", async () => {
    await sync();

    expect(factoryFile()["run-name"]).toContain(
      "inputs.ticket && format(contains(inputs.ticket, '/') && 'Build {0}' || 'Build #{0}', inputs.ticket) ||",
    );
  });

  it("passes each of the ticket system's secrets, by name, from lunamill.yml alone", async () => {
    const written = await workflows(withCredential);

    expect(
      factoryFile(written.get(LUNAMILL_FILE)).jobs.lunamill.secrets.extra,
    ).toBe(extra(NAMES));
    for (const name of NAMES)
      expect(written.get(REVIEW_FILE)).not.toContain(name);
  });

  it("passes none for GitHub's tickets, which read the workflow's own token", async () => {
    const written = await workflows();

    expect(
      factoryFile(written.get(LUNAMILL_FILE)).jobs.lunamill.secrets,
    ).not.toHaveProperty("extra");
  });

  it("adds one line to lunamill.yml, and changes no other", async () => {
    const before = await workflows();
    for (const [path, text] of await workflows(withCredential)) {
      const was = before.get(path)!.split("\n");
      const added = text.split("\n").filter((line) => !was.includes(line));
      expect(added, path).toEqual(
        path === LUNAMILL_FILE ? [`      extra: ${extra(NAMES)}`] : [],
      );
      expect(text.split("\n").filter((line) => !added.includes(line))).toEqual(
        was,
      );
    }
  });

  it("writes a name the .npmrc also reads once, after .npmrc's own", async () => {
    put(root, ".npmrc", "//npm.example/:_authToken=${FAKE_TICKETS_TOKEN}\n");
    const written = await workflows(withCredential);

    expect(
      factoryFile(written.get(LUNAMILL_FILE)).jobs.lunamill.secrets.extra,
    ).toBe(extra(["FAKE_TICKETS_TOKEN", "FAKE_TICKETS_EMAIL"]));
  });

  const settingsJson = async (systems?: typeof withCredential) =>
    JSON.parse(
      (
        await plan(PACKAGE, root, await resolved(EVERY), "main", systems)
      ).write.get(".claude/settings.json")!,
    ) as {
      hooks: Record<
        string,
        { matcher?: string; hooks: { command: string }[] }[]
      >;
    };

  it.each<[string, typeof withCredential | undefined]>([
    ["GitHub's tickets", undefined],
    ["a ticket system that keeps a credential on the machine", withCredential],
  ])(
    "guards the credentials file for reading, searching, and listing files with %s",
    async (_, systems) => {
      const groups = (await settingsJson(systems)).hooks.PreToolUse!;
      expect(groups.map((g) => g.matcher)).toEqual([
        "Bash",
        "Read|Grep|Glob",
        "Agent|Task",
      ]);
      expect(groups[1]!.hooks[0]!.command).toMatch(/ guard credentials$/);
    },
  );
});

describe("the board part", () => {
  const with_ = (board: number | null, statuses: boolean) =>
    ({
      prReview: { enabled: false, rounds: 2 },
      tickets: { board, statuses },
      merge: { automatic: { allow: [] }, approvalPolicies: [] },
      builds: { trigger: "manual" },
    }) as unknown as Settings;

  it("is on with a board, or with a ticket system that has statuses of its own", () => {
    expect(partsOn(with_(1, false), () => false)).toEqual(["board"]);
    expect(partsOn(with_(null, true), () => false)).toEqual(["board"]);
    expect(partsOn(with_(null, false), () => false)).toEqual([]);
  });
});

describe("the approval policies part", () => {
  it("is on when the settings have a policy that is not turned off", () => {
    const s = (approvalPolicies: unknown[]) =>
      ({
        prReview: { enabled: false, rounds: 2 },
        tickets: { board: null, statuses: false },
        merge: { automatic: { allow: [] }, approvalPolicies },
        builds: { trigger: "manual" },
      }) as unknown as Settings;
    expect(partsOn(s([{ name: "licenses" }]), () => false)).toEqual([
      "approval-policies",
    ]);
    expect(partsOn(s([]), () => false)).toEqual([]);
  });
});

describe("lunamill sync --check: the repository line", () => {
  const STALE =
    "✗ repository: .lunamill/config.yaml says o/r, and this pull request is in o/renamed. Change the line and run lunamill sync.";

  it("fails on a pull request in a repository of another name, before anything else is asked", async () => {
    const r = await sync(["--check"], settings(FULL), null, {
      pullIn: "o/renamed",
    });
    expect(r).toEqual({ code: 1, out: [], err: [STALE] });
  });

  it.each([["O/R"], [null]])("says nothing of %s", async (pullIn) => {
    await sync();
    const r = await sync(["--check"], settings(FULL), "main", { pullIn });
    expect(r.code).toBe(0);
  });

  it("says nothing of a sync that writes", async () => {
    const r = await sync([], settings(FULL), "main", { pullIn: "o/renamed" });
    expect(r.code).toBe(0);
  });

  it("reads the repository of a pull request's run, in that run's checkout and no other", () => {
    const run = {
      GITHUB_EVENT_NAME: "pull_request",
      GITHUB_REPOSITORY: "o/renamed",
      GITHUB_WORKSPACE: "/work/r",
    };
    expect(pullIn(run, "/work/r")).toBe("o/renamed");
    expect(pullIn(run, "/tmp/elsewhere")).toBeNull();
    expect(pullIn({ ...run, GITHUB_EVENT_NAME: "push" }, "/work/r")).toBeNull();
    expect(pullIn({}, "/work/r")).toBeNull();
  });
});

describe("lunamill sync in a checkout an earlier release set up", () => {
  const OLD = {
    ".claude/lunamill.yaml": "version: 1\n",
    ".claude/lunamill.lock": "version: 0.1.32\n",
    ".claude/lunamill/rules.md": "rules\n",
    "CLAUDE.md": "# Ours\n\n@.claude/lunamill/rules.md\n",
  };

  it("moves the old files before anything else, says so, then syncs", async () => {
    for (const [path, text] of Object.entries(OLD)) put(root, path, text);

    const r = await sync();

    expect(r.code).toBe(0);
    expect(r.out.slice(0, 3)).toEqual([
      "moved .claude/lunamill.yaml → .lunamill/config.yaml",
      "moved .claude/lunamill.lock → .lunamill/config.lock",
      "moved .claude/lunamill/rules.md → .lunamill/rules.md",
    ]);
    expect(read("CLAUDE.md")).toBe("# Ours\n\n@.lunamill/rules.md\n");
    expect(read(".lunamill/rules.md")).toBe("rules\n");
    expect(read(".claude/lunamill.yaml")).toBeNull();
  });

  it("moves nothing on --check", async () => {
    for (const [path, text] of Object.entries(OLD)) put(root, path, text);

    await sync(["--check"]);

    expect(read(".claude/lunamill.yaml")).toBe("version: 1\n");
    expect(read(".lunamill/config.yaml")).toBeNull();
  });
});
