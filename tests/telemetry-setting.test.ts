import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TelemetryEvent } from "@lunamill-ai/telemetry";
import { run } from "../src/telemetry/commands.mts";
import { emit, type Emitted } from "../src/telemetry/emit.mts";
import { recordRun, sendPull } from "../src/telemetry/publish.mts";
import {
  record,
  recordPull,
  recordReadyMoves,
} from "../src/telemetry/record.mts";
import { checkoutSays, repositorySays } from "../src/telemetry/settings.mts";
import { Spool } from "../src/telemetry/spool.mts";
import { memoryCodeHost } from "./memory-code-host";
import { memoryTickets } from "./memory-tickets";
import {
  loseLock,
  LOST,
  repositoryAt,
  setTelemetry,
  settingsWith,
  worktreeOf,
} from "./telemetry-repository";

const OFF = "telemetry: false\n";
const STAGES = "telemetry:\n  detail: stages\n";

let dir: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "telemetry-setting-"));
  env = {
    XDG_CONFIG_HOME: join(dir, "config"),
    LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool"),
    LUNAMILL_TELEMETRY_URL: "http://api.test",
    LUNAMILL_TELEMETRY_TOKEN: "lmk_1",
  };
  // The test runner turns telemetry off for every other test.
  vi.stubEnv("LUNAMILL_TELEMETRY", "");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const repo = (telemetry?: string) => repositoryAt(join(dir, "repo"), telemetry);
const lost = () => {
  const root = repo("");
  loseLock(root);
  return root;
};

/** A fetch that takes every event, and keeps it. */
function app() {
  const sent: TelemetryEvent[] = [];
  const fetch = (async (_: string, init: RequestInit) => {
    const { events } = JSON.parse(
      gunzipSync(init.body as Buffer).toString(),
    ) as { events: TelemetryEvent[] };
    sent.push(...events);
    return new Response(
      JSON.stringify({ accepted: events.length, duplicates: 0, rejected: [] }),
      { status: 202 },
    );
  }) as unknown as typeof globalThis.fetch;
  return { fetch, sent };
}

const queue = () => new Spool(join(dir, "spool"));
const claimed: Emitted = { type: "ticket.status", data: { to: "claimed" } };
const waiting: TelemetryEvent = {
  id: "0b6f3d2e-1c4a-4b5e-9f00-123456789abc",
  v: 1,
  type: "ticket.status",
  at: "2026-11-29T12:00:00.000Z",
  where: "local",
  repo: "acme/earlier",
  ticket: "3",
  pr: null,
  stage: null,
  session: null,
  lunamill: "1.2.3",
  skills: null,
  data: { from: null, to: "claimed" },
};

describe("what a checkout's config says of telemetry", () => {
  it.each([
    ["nothing", "", { state: "on", detail: "skills" }],
    ["detail: stages", STAGES, { state: "on", detail: "stages" }],
    ["false", OFF, { state: "off" }],
  ])("reads telemetry written as %s", async (_, telemetry, says) => {
    const root = repo(telemetry);
    expect(await checkoutSays({}, root)).toEqual(says);
    expect(await repositorySays({}, root)).toEqual(says);
  });

  it("says nothing where Lunamill is not set up, and where the folder is gone", async () => {
    expect(await repositorySays({}, repo())).toEqual({ state: "none" });
    expect(await repositorySays({}, join(dir, "gone"))).toEqual({
      state: "none",
    });
  });

  it("can't be read with no lock, or with one from other settings", async () => {
    const root = repo("");
    writeFileSync(join(root, ".lunamill/config.yaml"), settingsWith(OFF));
    expect(await repositorySays({}, root)).toEqual({
      state: "unreadable",
      reason: expect.stringContaining("lunamill sync"),
    });
    loseLock(root);
    expect(await repositorySays({}, root)).toEqual({
      state: "unreadable",
      reason: LOST,
    });
  });

  it("is a worktree's own config, not its main checkout's", async () => {
    const tree = worktreeOf(repo(""), join(dir, "tree"));
    setTelemetry(tree, OFF);
    expect(await checkoutSays({}, join(tree, ".lunamill"))).toEqual({
      state: "off",
    });
  });

  it("is what LUNAMILL_LOCK names for the command's own checkout, and never for another repository", async () => {
    const root = repo("");
    const other = repositoryAt(join(dir, "other"), OFF);
    const named = { LUNAMILL_LOCK: join(other, ".lunamill/config.lock") };
    expect(await checkoutSays(named, root)).toEqual({ state: "off" });
    expect(await repositorySays(named, root)).toMatchObject({ state: "on" });
  });
});

describe("emit, by the repository's config", () => {
  it.each([
    ["is off", () => repo(OFF)],
    ["can't be read", lost],
  ])("writes and sends nothing when it %s", async (_, root) => {
    const { fetch, sent } = app();
    expect(await emit(claimed, { env, fetch, cwd: root() })).toBeNull();
    expect(sent).toEqual([]);
    expect(existsSync(join(dir, "spool"))).toBe(false);
  });

  it.each([
    ["is on", () => repo("telemetry: true\n")],
    ["is not there", () => repo()],
  ])("sends when it %s", async (_, root) => {
    const { fetch, sent } = app();
    await emit(claimed, { env, fetch, cwd: root() });
    expect(sent.map((e) => e.type)).toEqual(["ticket.status"]);
  });

  it("sends an event from before one repository was turned off, with the next send of another", async () => {
    queue().add(waiting, 1);
    const { fetch, sent } = app();

    await emit(claimed, { env, fetch, cwd: repo(OFF) });
    expect(sent).toEqual([]);
    await emit(claimed, {
      env,
      fetch,
      cwd: repositoryAt(join(dir, "on"), ""),
    });

    expect(sent.map((e) => e.repo)).toEqual(["acme/earlier", null]);
  });

  describe("with detail: stages", () => {
    const run = {
      run: "toolu_b",
      kind: "skill",
      name: "deploy",
      source: "repository",
      parent: null,
    } as const;
    const request: Emitted<"session.request"> = {
      type: "session.request",
      session: "s1",
      data: {
        model: "claude-opus-5-5",
        input: 1,
        output: 2,
        cacheRead: 3,
        cacheWrite5m: 4,
        cacheWrite1h: 5,
        agent: "toolu_a",
      },
    };
    const started: Emitted<"run.started"> = {
      type: "run.started",
      session: "s1",
      data: run,
    };
    const ended: Emitted<"run.ended"> = {
      type: "run.ended",
      session: "s1",
      data: { run: run.run, ended: "exact" },
    };

    it("leaves out each run and a request's agent, and sends the rest as given", async () => {
      const on = app();
      await emit([claimed, request, started, ended], {
        env,
        fetch: on.fetch,
        cwd: repositoryAt(join(dir, "on"), ""),
      });
      expect(on.sent.map((e) => e.type)).toEqual([
        "ticket.status",
        "session.request",
        "run.started",
        "run.ended",
      ]);

      const { fetch, sent } = app();
      await emit([claimed, request, started, ended], {
        env,
        fetch,
        cwd: repo(STAGES),
      });

      expect(sent.map((e) => [e.type, e.data])).toEqual([
        ["ticket.status", on.sent[0]!.data],
        ["session.request", { ...on.sent[1]!.data, agent: null }],
      ]);
      expect(request.data.agent).toBe("toolu_a");
    });

    it("sends what waits when it leaves out every event it was given", async () => {
      queue().add(waiting, 1);
      const { fetch, sent } = app();
      await emit(started, { env, fetch, cwd: repo(STAGES) });
      expect(sent.map((e) => e.id)).toEqual([waiting.id]);
    });
  });
});

describe("what a command records in a repository that is off", () => {
  const asked = () => {
    throw new Error("asked");
  };

  it.each([
    ["is off", () => repo(OFF)],
    ["can't be read", lost],
  ])("reads nothing to record when it %s", async (_, root) => {
    const cwd = root();
    const { fetch, sent } = app();
    const { codeHost, log } = memoryCodeHost([], {});
    const { tickets } = memoryTickets([]);

    await record(claimed, env, { fetch, cwd });
    await recordPull(codeHost, "acme/app", 31, env, { fetch, cwd });
    expect(
      await recordReadyMoves(
        { ...tickets, readyMoves: asked },
        { label: "lunamill", env } as never,
        { fetch, cwd },
      ),
    ).toBe(true);

    expect(log).toEqual([]);
    expect(sent).toEqual([]);
    // A read that threw would be kept as the reason nothing was recorded.
    expect(existsSync(join(dir, "spool"))).toBe(false);
  });
});

describe("what Publish sends for a cloud run, by the default branch's config", () => {
  const handedOver = () => {
    const left = join(dir, "left");
    mkdirSync(join(left, "out"), { recursive: true });
    writeFileSync(
      join(left, "out/cost.json"),
      JSON.stringify({ session: "s1", ms: 60000 }),
    );
    writeFileSync(
      join(left, "out/usage.json"),
      JSON.stringify({
        session: "s1",
        started: "2026-11-29T12:00:00.000Z",
        ended: "2026-11-29T12:10:00.000Z",
        requests: [
          {
            id: "11111111-1111-5111-8111-111111111111",
            at: "2026-11-29T12:05:00.000Z",
            agent: "toolu_a",
            model: "claude-opus-5-5",
            input: 1,
            output: 2,
            cacheRead: 3,
            cacheWrite5m: 4,
            cacheWrite1h: 5,
            usd: 0.5,
          },
        ],
        runs: [
          {
            run: "toolu_b",
            kind: "skill",
            name: "lunamill-build",
            source: "lunamill",
            parent: null,
            at: "2026-11-29T12:01:00.000Z",
            ends: [{ at: "2026-11-29T12:09:00.000Z", ended: "exact" }],
          },
        ],
        claude: [],
      }),
    );
    return left;
  };
  const publish = (left: string, cwd: string, fetch: typeof globalThis.fetch) =>
    recordRun(
      left,
      { kind: "build", repository: "acme/app", ticket: "12" },
      { pull: 7, opened: true, outcome: "pr" },
      env,
      { fetch, cwd },
    );
  const agents = (sent: TelemetryEvent[]) =>
    sent
      .filter((e) => e.type === "session.request")
      .map((e) => (e.data as { agent: string | null }).agent);
  const down = (async () =>
    new Response(null, { status: 503 })) as unknown as typeof globalThis.fetch;

  it("sends nothing, keeps nothing, and says nothing when it is off", async () => {
    const left = handedOver();
    const off = repo(OFF);
    const { codeHost, log } = memoryCodeHost([], {});

    expect(await publish(left, off, down)).toEqual([]);
    expect(
      await sendPull(codeHost, "acme/app", 31, env, { fetch: down, cwd: off }),
    ).toBeNull();

    expect(log).toEqual([]);
    expect(existsSync(join(left, "unsent"))).toBe(false);
    expect(existsSync(join(dir, "spool"))).toBe(false);
  });

  it("says nothing of a run's cost it could not read when it is off", async () => {
    const left = handedOver();
    writeFileSync(join(left, "out/cost.json"), "{");
    expect(await publish(left, repo(""), down)).toEqual([
      expect.stringMatching(/^Usage not sent: /),
    ]);

    setTelemetry(join(dir, "repo"), OFF);
    expect(await publish(left, join(dir, "repo"), down)).toEqual([]);
  });

  it("sends the run whole when it is on, and names no skill or agent with detail: stages", async () => {
    const left = handedOver();
    const whole = app();
    await publish(left, repo(""), whole.fetch);
    expect(whole.sent.map((e) => e.type)).toEqual(
      expect.arrayContaining(["run.started", "run.ended"]),
    );
    expect(agents(whole.sent)).toEqual(["toolu_a"]);

    setTelemetry(join(dir, "repo"), STAGES);
    const stages = app();
    await publish(left, join(dir, "repo"), stages.fetch);

    expect(stages.sent.map((e) => e.type).sort()).toEqual(
      whole.sent
        .map((e) => e.type)
        .filter((t) => !t.startsWith("run."))
        .sort(),
    );
    expect(agents(stages.sent)).toEqual([null]);
  });
});

describe("lunamill telemetry status and flush, by the checkout's config", () => {
  const command = async (
    name: "status" | "flush",
    cwd: string,
    over: Record<string, string | undefined> = {},
  ) => {
    const out: string[] = [];
    const err: string[] = [];
    const { fetch, sent } = app();
    const code = await run("telemetry", [name], {
      env: { ...env, ...over },
      cwd,
      fetch,
      now: () => 0,
      out: (l: string) => out.push(l),
      err: (l: string) => err.push(l),
    });
    return { code, out, err, sent };
  };
  const BY_CONFIG = "Off: telemetry is false in this repository's config.";
  const NO_KEY = { LUNAMILL_TELEMETRY_TOKEN: undefined };

  it("says the config turned it off, and then what it says today", async () => {
    queue().add(waiting, 1);
    const on = await command("status", repo(""));
    expect(on.out[0]).toMatch(/^On: /);

    setTelemetry(join(dir, "repo"), OFF);
    const off = await command("status", join(dir, "repo"));

    expect(off.out).toEqual([BY_CONFIG, ...on.out.slice(1)]);
    expect(off.code).toBe(0);
  });

  it.each([
    [
      "the environment before the config",
      { DO_NOT_TRACK: "1" },
      "Off: DO_NOT_TRACK is set.",
    ],
    ["the config before a key that is not there", NO_KEY, BY_CONFIG],
  ])("names %s", async (_, over, line) => {
    expect((await command("status", repo(OFF), over)).out[0]).toBe(line);
  });

  it("says why the config can't be read as any command does", async () => {
    expect((await command("status", lost())).out[0]).toBe(`Off: ${LOST}`);
  });

  it.each([
    ["is on", {}, /^On: /],
    ["has no key", NO_KEY, /^Off: no key\. /],
  ])(
    "says what it says today where Lunamill is not set up, when the machine %s",
    async (_, over, line) => {
      expect((await command("status", dir, over)).out[0]).toMatch(line);
      expect((await command("status", repo(), over)).out[0]).toMatch(line);
    },
  );

  it.each([
    ["is off", () => repo(OFF)],
    ["can't be read", lost],
  ])("flushes nothing when the config %s", async (_, root) => {
    queue().add(waiting, 1);
    const { code, out, err, sent } = await command("flush", root());

    expect(code).toBe(1);
    expect(out).toEqual([]);
    expect(err).toEqual([
      "✗ Telemetry is off. lunamill telemetry status says why.",
    ]);
    expect(sent).toEqual([]);
    expect(queue().list()).toHaveLength(1);
  });
});
