import * as fs from "node:fs";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";

// Passes through, so a test can see the names the spool writes to.
vi.mock("node:fs", async (original) => {
  const real = await original<typeof import("node:fs")>();
  return { ...real, writeFileSync: vi.fn(real.writeFileSync) };
});
import {
  listPrice,
  SCHEMA_VERSION,
  validateEvent,
  type TelemetryEvent,
} from "@lunamill-ai/telemetry";
import { activeMs } from "../src/lib/active-time.mts";
import { usageByModel } from "../src/lib/usage.mts";
import { run } from "../src/telemetry/commands.mts";
import {
  emit,
  loadTelemetry,
  skillsHash,
  telemetryModule,
} from "../src/telemetry/emit.mts";
import { requestKey } from "../src/telemetry/device.mts";
import {
  recordRun,
  runEvents,
  type CloudUsage,
} from "../src/telemetry/publish.mts";
import { recording } from "../src/telemetry/record.mts";
import {
  machineSessions,
  sendSession,
  sessionEvents,
  whereFor,
  workEvent,
  type Window,
} from "../src/telemetry/session-send.mts";
import {
  readRecord,
  writeRecord,
  type SessionRecord,
} from "../src/telemetry/sessions.mts";
import * as telemetryIds from "@lunamill-ai/telemetry";
import { backoff, send } from "../src/telemetry/send.mts";
import { apiHost, turnedOff } from "../src/telemetry/settings.mts";
import { Spool } from "../src/telemetry/spool.mts";
import { repositoryAt } from "./telemetry-repository";

const HERE = process.cwd();
let dir: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "telemetry-"));
  env = {
    XDG_CONFIG_HOME: join(dir, "config"),
    LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool"),
    LUNAMILL_TELEMETRY_URL: "http://api.test",
  };
  // The test runner turns telemetry off for every other test.
  vi.stubEnv("LUNAMILL_TELEMETRY", "");
  // So that no event waits on what this repository's own config says.
  process.chdir(dir);
});
afterEach(() => {
  process.chdir(HERE);
  rmSync(dir, { recursive: true, force: true });
});

const event = (over: Partial<TelemetryEvent> = {}): TelemetryEvent => ({
  id: "0b6f3d2e-1c4a-4b5e-9f00-123456789abc",
  v: SCHEMA_VERSION,
  type: "ticket.status",
  at: "2026-11-29T12:00:00.000Z",
  where: "local",
  repo: "acme/app",
  ticket: "12",
  pr: null,
  stage: "build",
  session: null,
  lunamill: "1.2.3",
  skills: null,
  data: { from: null, to: "claimed" },
  ...over,
});

/** A fetch that answers each call in turn, and keeps what it was sent. */
function fakeFetch(...answers: (Response | Error)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const answer = answers.shift() ?? new Response(null, { status: 202 });
    if (answer instanceof Error) throw answer;
    return answer;
  }) as unknown as typeof fetch;
  return { f, calls };
}

const sentEvents = (init: RequestInit) =>
  (
    JSON.parse(gunzipSync(init.body as Buffer).toString()) as {
      events: TelemetryEvent[];
    }
  ).events;

describe("the event schema", () => {
  it("keeps only the fields it lists", () => {
    const checked = validateEvent({
      ...event(),
      prompt: "secret",
      data: { to: "claimed", diff: "secret" },
    });
    expect(checked).toEqual({
      ok: true,
      event: { ...event(), data: { to: "claimed" } },
    });
  });

  it.each([
    ["an unknown type", { type: "prompt.sent" }],
    ["a path for a repository", { repo: "/home/me/app" }],
    ["text in an id", { ticket: "fix the login page" }],
    ["a version it does not know", { v: SCHEMA_VERSION + 1 }],
    ["a negative count", { pr: -1 }],
  ])("refuses %s", (_, over) => {
    expect(validateEvent(event(over as never)).ok).toBe(false);
  });

  it("keeps a session's active time, and only its milliseconds", () => {
    const active = { ...event(), type: "session.active" as const };
    expect(
      validateEvent({ ...active, data: { ms: 90_000, prompt: "secret" } }),
    ).toEqual({ ok: true, event: { ...active, data: { ms: 90_000 } } });
  });

  it.each([
    ["missing", {}],
    ["negative", { ms: -1 }],
    ["fractional", { ms: 1.5 }],
  ])("refuses an active time that is %s", (_, data) => {
    expect(validateEvent({ ...event(), type: "session.active", data }).ok).toBe(
      false,
    );
  });

  it.each(["open", "completed", "not planned"])(
    "keeps a ticket's state %s",
    (state) => {
      const ticket = { ...event(), type: "ticket.state" as const };
      expect(validateEvent({ ...ticket, data: { state } })).toEqual({
        ok: true,
        event: { ...ticket, data: { state } },
      });
    },
  );

  it.each(["merged", "closed", "", null])(
    "refuses a ticket's state of %j",
    (state) => {
      expect(
        validateEvent({ ...event(), type: "ticket.state", data: { state } }).ok,
      ).toBe(false);
    },
  );

  it.each(["37", null])(
    "keeps a pull request's ticket, stated as %j, with empty data",
    (ticket) => {
      const stated = { ...event(), type: "pr.ticket" as const, pr: 31, ticket };
      expect(validateEvent({ ...stated, data: { state: "x" } })).toEqual({
        ok: true,
        event: { ...stated, data: {} },
      });
    },
  );

  it.each(["opened", "ready", "draft", "merged", "closed", "reopened"])(
    "keeps a pull request's state %s, with or without whether it opened as a draft",
    (state) => {
      const pr = { ...event(), type: "pr.state" as const, pr: 31 };
      for (const data of [
        { state },
        { state, draft: true },
        { state, draft: false },
      ])
        expect(validateEvent({ ...pr, data })).toEqual({
          ok: true,
          event: { ...pr, data },
        });
    },
  );

  it.each([
    ["state", { state: "waiting" }],
    ["draft", { state: "opened", draft: "yes" }],
  ])("refuses a pull request's %s it does not know", (_, data) => {
    expect(
      validateEvent({ ...event(), type: "pr.state", pr: 31, data }).ok,
    ).toBe(false);
  });

  const ciRun = {
    commit: "0123456789abcdef0123456789abcdef01234567",
    workflow: "71234567",
    start: "2026-11-29T11:58:00.000Z",
    result: "passed",
  };

  it.each(["passed", "failed", "canceled", "skipped"])(
    "keeps a CI attempt that %s",
    (result) => {
      const run = { ...event(), type: "ci.run" as const, pr: 31 };
      expect(validateEvent({ ...run, data: { ...ciRun, result } })).toEqual({
        ok: true,
        event: { ...run, data: { ...ciRun, result } },
      });
    },
  );

  it.each([
    ["no commit", { commit: undefined }],
    ["no workflow", { workflow: undefined }],
    ["a start that is not a time", { start: "soon" }],
    ["a result it does not know", { result: "success" }],
  ])("refuses a CI attempt with %s", (_, over) => {
    expect(
      validateEvent({
        ...event(),
        type: "ci.run",
        pr: 31,
        data: { ...ciRun, ...over },
      }).ok,
    ).toBe(false);
  });

  it("still takes a CI result an older Lunamill sends", () => {
    expect(
      validateEvent({
        ...event(),
        type: "ci.result",
        pr: 31,
        data: { passed: true, ms: 1200 },
      }).ok,
    ).toBe(true);
  });

  const request = {
    model: "claude-opus-5-5",
    input: 2,
    cacheWrite5m: 0,
    cacheWrite1h: 33892,
    cacheRead: 35513,
    output: 484,
  };

  it.each([
    ["no agent", { agent: null }],
    [
      "an agent and a price",
      { agent: "toolu_01NcY5aPq8eLw2Zr6tDv0Hm9", usd: 0.24 },
    ],
    ["no price", { agent: null }],
  ])("keeps a request with %s", (_, over) => {
    const r = { ...event(), type: "session.request" as const, ticket: null };
    const data = { ...request, ...over };
    expect(validateEvent({ ...r, data })).toEqual({
      ok: true,
      event: { ...r, data },
    });
  });

  it.each([
    ["no model", { model: undefined }],
    ["a fractional count", { output: 1.5 }],
    ["a negative count", { cacheRead: -1 }],
    ["a negative price", { usd: -0.01 }],
    ["an agent that is a number", { agent: 7 }],
  ])("refuses a request with %s", (_, over) => {
    expect(
      validateEvent({
        ...event(),
        type: "session.request",
        data: { ...request, agent: null, ...over },
      }).ok,
    ).toBe(false);
  });

  it.each(["session.working", "session.work"] as const)(
    "keeps a %s whose start is not after its time, and refuses one whose start is",
    (type) => {
      const at = "2026-11-29T12:00:00.000Z";
      for (const start of [at, "2026-11-29T11:00:00.000Z"])
        expect(
          validateEvent({ ...event(), type, at, data: { start } }),
        ).toEqual({
          ok: true,
          event: { ...event(), type, at, data: { start } },
        });
      for (const data of [
        { start: "2026-11-29T12:00:01.000Z" },
        { start: "soon" },
        {},
      ])
        expect(validateEvent({ ...event(), type, at, data }).ok).toBe(false);
    },
  );

  const started = {
    run: "toolu_01Hx7qR2mVd9KpT4sWc8bN3e",
    kind: "skill",
    name: "lunamill-refine",
    source: "lunamill",
    parent: null,
  };

  it.each<[string, Record<string, unknown>]>([
    ["a named skill", started],
    [
      "a personal agent with no name",
      { run: "toolu_1", kind: "agent", source: "personal", parent: "toolu_0" },
    ],
    ...["repository", "plugin", "built-in"].map(
      (source): [string, Record<string, unknown>] => [
        `a ${source} skill`,
        { ...started, source },
      ],
    ),
  ])("keeps the start of %s", (_, data) => {
    const r = { ...event(), type: "run.started" as const };
    expect(validateEvent({ ...r, data })).toEqual({
      ok: true,
      event: { ...r, data },
    });
  });

  it.each([
    ["no run", { run: undefined }],
    ["a kind it does not know", { kind: "hook" }],
    ["a source it does not know", { source: "home" }],
    ["a parent that is a number", { parent: 3 }],
  ])("refuses a run's start with %s", (_, over) => {
    expect(
      validateEvent({
        ...event(),
        type: "run.started",
        data: { ...started, ...over },
      }).ok,
    ).toBe(false);
  });

  it.each(["exact", "skill-end", "rule"])(
    "keeps a run that ended by %s",
    (ended) => {
      const r = { ...event(), type: "run.ended" as const };
      const data = { run: "toolu_1", ended };
      expect(validateEvent({ ...r, data })).toEqual({
        ok: true,
        event: { ...r, data },
      });
    },
  );

  it.each([
    ["no run", { ended: "exact" }],
    ["an end it does not know", { run: "toolu_1", ended: "turn" }],
  ])("refuses a run's end with %s", (_, data) => {
    expect(validateEvent({ ...event(), type: "run.ended", data }).ok).toBe(
      false,
    );
  });

  it.each(["reviewer.run", "review.round"])(
    "refuses a %s as a type that is not valid",
    (type) => {
      expect(validateEvent({ ...event(), type, data: {} })).toEqual({
        ok: false,
        reason: "type is not valid",
      });
    },
  );

  it("refuses data a type requires and lacks", () => {
    expect(validateEvent({ ...event(), data: {} })).toEqual({
      ok: false,
      reason: "data.to is missing",
    });
  });

  it("prices tokens at list price, whatever the model's suffix", () => {
    const tokens = {
      input: 1_000_000,
      cacheWrite5m: 0,
      cacheWrite1h: 0,
      cacheRead: 0,
      output: 1_000_000,
    };
    expect(listPrice("claude-opus-5-5[1m]", tokens)).toBe(24);
    expect(listPrice("claude-opus-5-5-20261001", tokens)).toBe(24);
    expect(listPrice("gpt-9", tokens)).toBeNull();
  });
});

describe("whether telemetry is on", () => {
  it("is off with no key, and on with one in the environment", () => {
    expect(recording(env)).toBe(false);
    expect(recording({ ...env, LUNAMILL_TELEMETRY_TOKEN: "lmk_1" })).toBe(true);
  });

  it.each([
    [{ DO_NOT_TRACK: "1" }, "DO_NOT_TRACK is set"],
    [{ LUNAMILL_TELEMETRY: "off" }, "LUNAMILL_TELEMETRY is off"],
    [{ DO_NOT_TRACK: "0" }, null],
  ])("reads %o as %s", (over, why) => {
    expect(turnedOff(over)).toBe(why);
  });

  it("is off, key or not, when the process's own environment says so", () => {
    vi.stubEnv("LUNAMILL_TELEMETRY", "off");
    expect(recording({ ...env, LUNAMILL_TELEMETRY_TOKEN: "lmk_1" })).toBe(
      false,
    );
  });
});

describe("the telemetry package", () => {
  it("is loaded from the checkout's source, not from its dist", async () => {
    const source = await import("../packages/telemetry/src/index.mts");
    expect((await loadTelemetry()).validateEvent).toBe(source.validateEvent);
  });

  it("is loaded from the package in compiled code", () => {
    expect(
      telemetryModule("file:///r/dist/telemetry/emit.mjs", () => true),
    ).toBe("@lunamill-ai/telemetry");
  });

  it("is loaded from the package where the source is not there", () => {
    expect(
      telemetryModule("file:///r/src/telemetry/emit.mts", () => false),
    ).toBe("@lunamill-ai/telemetry");
  });
});

describe("emit", () => {
  it("writes and sends nothing without a key", async () => {
    const { f, calls } = fakeFetch();
    expect(
      await emit(
        { type: "ticket.status", data: { to: "claimed" } },
        { env, fetch: f },
      ),
    ).toBeNull();
    expect(calls).toEqual([]);
    expect(() => readdirSync(join(dir, "spool"))).toThrow();
  });

  it("fills in the envelope and sends with the key", async () => {
    const { f, calls } = fakeFetch(new Response(null, { status: 202 }));
    const sent = await emit(
      {
        type: "ticket.status",
        repo: "acme/app",
        ticket: "12",
        data: { to: "claimed" },
      },
      {
        env: { ...env, LUNAMILL_TELEMETRY_TOKEN: "lmk_1" },
        fetch: f,
        cwd: dir,
        now: () => Date.parse("2026-11-29T12:00:00Z"),
      },
    );
    expect(sent).toEqual({
      state: "sent",
      events: 1,
      rejected: 0,
      accepted: 0,
    });
    expect(calls[0]!.url).toBe("http://api.test/v1/events");
    expect(
      (calls[0]!.init.headers as Record<string, string>).authorization,
    ).toBe("Bearer lmk_1");
    const [e] = sentEvents(calls[0]!.init);
    expect(e).toMatchObject({
      v: SCHEMA_VERSION,
      type: "ticket.status",
      at: "2026-11-29T12:00:00.000Z",
      where: "local",
      repo: "acme/app",
      ticket: "12",
      data: { to: "claimed" },
    });
    expect(new Spool(join(dir, "spool")).list()).toEqual([]);
  });

  it("keeps the event when the API is down, and never throws", async () => {
    const { f } = fakeFetch(new TypeError("fetch failed"));
    const sent = await emit(
      { type: "ticket.status", data: { to: "claimed" } },
      { env: { ...env, LUNAMILL_TELEMETRY_TOKEN: "lmk_1" }, fetch: f },
    );
    expect(sent).toMatchObject({ state: "failed" });
    expect(new Spool(join(dir, "spool")).list()).toHaveLength(1);
  });
});

describe("the spool", () => {
  it("never shows a half-written event under its final name", () => {
    const write = vi.mocked(fs.writeFileSync);
    write.mockClear();
    const spool = new Spool(join(dir, "spool"));
    spool.add(event(), 1);
    const written = write.mock.calls.map(([file]) => String(file));
    expect(written).toHaveLength(1);
    expect(written[0]).not.toMatch(/\.json$/);
    expect(spool.list().map((q) => q.event.id)).toEqual([event().id]);
  });

  it("keeps the events added in one millisecond in the order they were added", () => {
    const spool = new Spool(join(dir, "spool"));
    const ids = Array.from({ length: 30 }, () => crypto.randomUUID());
    for (const id of ids) spool.add(event({ id }), 1);
    expect(spool.list().map((q) => q.event.id)).toEqual(ids);
  });
});

describe("send", () => {
  const spoolWith = (n: number) => {
    const spool = new Spool(join(dir, "spool"));
    for (let i = 0; i < n; i++)
      spool.add(
        event({ id: `0b6f3d2e-1c4a-4b5e-9f00-${String(i).padStart(12, "0")}` }),
        1000 + i,
      );
    return spool;
  };
  const deps = (spool: Spool, f: typeof fetch, now = () => 5000) => ({
    spool,
    url: "http://api.test",
    key: "lmk_1",
    version: "1.2.3",
    now,
    fetch: f,
  });

  it("sends in batches of 100, oldest first", async () => {
    const spool = spoolWith(150);
    const { f, calls } = fakeFetch();
    expect(await send(deps(spool, f))).toEqual({
      state: "sent",
      events: 150,
      rejected: 0,
      accepted: 0,
    });
    expect(calls.map((c) => sentEvents(c.init).length)).toEqual([100, 50]);
    expect(sentEvents(calls[0]!.init)[0]!.id).toMatch(/000000000000$/);
    expect(spool.list()).toEqual([]);
  });

  it("counts the events each batch's answer lists as rejected, and those it stored as new", async () => {
    const rejecting = (n: number) =>
      new Response(
        JSON.stringify({
          accepted: 40 + n,
          rejected: Array.from({ length: n }, (_, index) => ({
            index,
            reason: "type is not valid",
          })),
        }),
        { status: 202 },
      );
    const { f } = fakeFetch(rejecting(2), rejecting(1));
    expect(await send(deps(spoolWith(150), f))).toEqual({
      state: "sent",
      events: 150,
      rejected: 3,
      accepted: 83,
    });
  });

  it("counts none rejected when the answer is not JSON", async () => {
    const { f } = fakeFetch(new Response("Accepted", { status: 202 }));
    expect(await send(deps(spoolWith(2), f))).toEqual({
      state: "sent",
      events: 2,
      rejected: 0,
      accepted: 0,
    });
  });

  it("keeps a refused batch, and waits as Retry-After says", async () => {
    const spool = spoolWith(2);
    const { f } = fakeFetch(
      new Response(null, { status: 503, headers: { "retry-after": "3600" } }),
    );
    expect(await send(deps(spool, f))).toEqual({
      state: "failed",
      reason: "http://api.test answered 503",
      sent: 0,
    });
    expect(spool.list()).toHaveLength(2);
    expect(spool.state().next).toBe(5000 + 3_600_000);
    const again = fakeFetch();
    expect(await send(deps(spool, again.f))).toEqual({
      state: "waiting",
      until: 5000 + 3_600_000,
    });
    expect(again.calls).toEqual([]);
  });

  it("backs off longer after each failure, up to six hours", () => {
    expect([1, 2, 3].map(backoff)).toEqual([30_000, 60_000, 120_000]);
    expect(backoff(30)).toBe(6 * 60 * 60 * 1000);
  });

  it("stops at its time budget", async () => {
    const spool = spoolWith(1);
    let t = 0;
    const { f } = fakeFetch();
    const sent = await send({
      ...deps(spool, f, () => (t += 4000)),
      timeoutMs: 3000,
    });
    expect(sent).toMatchObject({ state: "failed", reason: "timed out" });
  });

  it("drops what is older than 30 days", async () => {
    const spool = spoolWith(1);
    const { f, calls } = fakeFetch();
    expect(
      await send(deps(spool, f, () => Date.now() + 31 * 24 * 3600 * 1000)),
    ).toEqual({ state: "nothing" });
    expect(calls).toEqual([]);
  });
});

describe("usage by model", () => {
  const line = (id: string, model: string, input: number, output: number) =>
    JSON.stringify({
      type: "assistant",
      requestId: id,
      timestamp: "2026-11-29T12:00:00Z",
      message: { model, usage: { input_tokens: input, output_tokens: output } },
    });

  it("sums each model's tokens, counting a repeated request once", () => {
    const rows = usageByModel([
      [
        line("a", "claude-opus-5-5", 1000, 100),
        line("a", "claude-opus-5-5", 1000, 200),
        line("b", "claude-sonnet-5-5", 10, 1),
        line("c", "local-model", 5, 5),
      ].join("\n"),
    ]);
    expect(rows.map((r) => [r.model, r.tokens.input, r.tokens.output])).toEqual(
      [
        ["claude-opus-5-5", 1000, 200],
        ["claude-sonnet-5-5", 10, 1],
        ["local-model", 5, 5],
      ],
    );
    expect(rows[0]!.dollars).toBeCloseTo(0.008, 9);
    expect(rows[2]!.dollars).toBeNull();
  });
});

describe("active time", () => {
  const MIN = 60_000;
  const at = (minutes: number) =>
    new Date(Date.parse("2026-11-29T12:00:00Z") + minutes * MIN).toISOString();
  const reply = (minutes: number, ...tools: [string, string][]) => ({
    type: "assistant",
    timestamp: at(minutes),
    message: {
      content: tools.map(([id, command]) => ({
        type: "tool_use",
        id,
        name: "Bash",
        input: { command },
      })),
    },
  });
  const result = (minutes: number, id = "t") => ({
    type: "user",
    timestamp: at(minutes),
    message: { content: [{ type: "tool_result", tool_use_id: id }] },
  });
  const typed = (minutes: number) => ({
    type: "user",
    timestamp: at(minutes),
    origin: { kind: "human" },
    message: { content: "go on" },
  });
  const notified = (minutes: number) => ({
    type: "user",
    timestamp: at(minutes),
    origin: { kind: "task-notification" },
    message: { content: "<task-notification>done</task-notification>" },
  });
  const other = (type: string, minutes: number) => ({
    type,
    timestamp: at(minutes),
  });
  const file = (...entries: object[]) =>
    entries.map((e) => JSON.stringify(e)).join("\n");
  const minutes = (
    texts: string[],
    since: string | null = null,
    until: string | null = null,
  ) => activeMs(texts, since, until) / MIN;

  it("counts the gaps that end in a model's reply or a tool's result", () => {
    expect(minutes([file(typed(0), reply(1), result(3), reply(4))])).toBe(4);
  });

  it("reads entries in time order, not the file's", () => {
    expect(minutes([file(reply(4), typed(0), result(3), reply(1))])).toBe(4);
  });

  it("skips every kind of entry but replies and messages", () => {
    expect(
      minutes([
        file(
          typed(0),
          reply(1),
          other("queue-operation", 2),
          result(3),
          other("system", 3.2),
          other("api-request", 3.5),
          reply(4),
        ),
      ]),
    ).toBe(4);
  });

  it("counts a wait on a person or on a background task as idle", () => {
    expect(
      minutes([file(reply(0), typed(30), reply(31), notified(50), reply(51))]),
    ).toBe(2);
  });

  it("counts a message that holds text beside a tool's result as idle", () => {
    const mixed = {
      ...result(5),
      message: {
        content: [
          { type: "text", text: "and also" },
          { type: "tool_result", tool_use_id: "t" },
        ],
      },
    };
    expect(minutes([file(reply(0), mixed, reply(6))])).toBe(1);
  });

  it("counts a reply after more than 10 minutes as idle", () => {
    expect(minutes([file(result(0), reply(12))])).toBe(0);
  });

  it("counts the first 10 minutes of a tool that ran longer", () => {
    expect(minutes([file(reply(0, ["t", "npm test"]), result(12))])).toBe(10);
  });

  it.each([
    ["checks", "lunamill pr wait-checks 12"],
    ["a watch", "cd ../work && lunamill pr watch 12"],
    ["a sleep", "sleep 60"],
    ["a polling loop", "until gh pr checks 1; do sleep 30; done"],
    ["a sleep on a later line", "echo waiting\nsleep 300"],
  ])("counts waiting on %s as idle", (_, command) => {
    expect(minutes([file(reply(0, ["a", command]), result(5, "a"))])).toBe(0);
  });

  it("counts a command that does not wait", () => {
    expect(minutes([file(reply(0, ["a", "npm test"]), result(5, "a"))])).toBe(
      5,
    );
  });

  it("counts time a subagent works beside the session once", () => {
    const main = file(reply(0, ["t", "Agent"]), result(10));
    const subagent = file(typed(2), reply(4), reply(12));
    expect(minutes([main, subagent])).toBe(12);
  });

  it("counts only the part of a gap after the last note", () => {
    expect(minutes([file(reply(0), reply(4))], at(3))).toBe(1);
  });

  it("counts only the part of a gap before the end time, and the rest after it", () => {
    const texts = [file(reply(0), reply(4))];
    expect(minutes(texts, null, at(3))).toBe(3);
    expect(minutes(texts, at(3), null)).toBe(1);
  });

  it("skips a line that is not JSON, and an entry with no time", () => {
    expect(
      minutes([
        [
          "not json",
          JSON.stringify(reply(0)),
          '{"type":"assistant"}',
          JSON.stringify(reply(2)),
        ].join("\n"),
      ]),
    ).toBe(2);
  });
});

describe("a session's send", () => {
  const SESSION = "s1";
  const FIRST = "2026-11-29T12:00:00.000Z";
  const at = (m: number, sec = 0) =>
    `2026-11-29T12:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.000Z`;
  const config = () => join(dir, "claude");
  const write = (name: string, lines: object[]) => {
    fs.mkdirSync(join(config(), "projects", "p", SESSION, "subagents"), {
      recursive: true,
    });
    fs.writeFileSync(
      join(config(), "projects", "p", name),
      lines.map((l) => JSON.stringify(l)).join("\n"),
    );
  };
  const reply = (time: string, id: string, extra: object = {}) => ({
    type: "assistant",
    timestamp: time,
    requestId: id,
    message: {
      model: "claude-opus-5-5",
      usage: { input_tokens: 10, output_tokens: 1 },
      ...extra,
    },
  });
  const user = (time: string) => ({
    type: "user",
    timestamp: time,
    message: {
      content: [{ type: "tool_result", tool_use_id: "t", content: "ok" }],
    },
  });
  const skill = (time: string, id: string) => [
    {
      type: "assistant",
      timestamp: time,
      requestId: `r-${id}`,
      message: {
        model: "claude-opus-5-5",
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [
          { type: "tool_use", id, name: "Skill", input: { skill: "deploy" } },
        ],
      },
    },
    {
      type: "user",
      timestamp: time,
      isMeta: true,
      sourceToolUseID: id,
      message: {
        content: [
          {
            type: "text",
            text: "Base directory for this skill: /home/x/skills/deploy\n\nGo.",
          },
        ],
      },
    },
  ];
  const on = () => ({
    ...env,
    LUNAMILL_TELEMETRY_TOKEN: "lmk_1",
    CLAUDE_CONFIG_DIR: config(),
  });
  const record = (over: Partial<SessionRecord> = {}): SessionRecord => {
    const r: SessionRecord = {
      session: SESSION,
      transcript: join(config(), "projects", "p", `${SESSION}.jsonl`),
      root: dir,
      repo: "acme/app",
      clock: join(dir, "clock"),
      firstSeen: FIRST,
      keyedFrom: FIRST,
      taken: [],
      ...over,
    };
    writeRecord(on(), r);
    return r;
  };
  const sendWith = async (
    r: SessionRecord,
    o: { windows?: Window[]; final?: boolean; answer?: Response } = {},
  ) => {
    const { f, calls } = fakeFetch(...(o.answer ? [o.answer] : []));
    await sendSession(
      r,
      { env: on(), windows: o.windows ?? [], final: o.final ?? false },
      { fetch: f, cwd: dir },
    );
    return calls.flatMap((c) => sentEvents(c.init));
  };

  it("sends each request, stretch, run, and the window it closed, from first seen on, with no ticket on any but the window", async () => {
    write(`${SESSION}.jsonl`, [
      reply("2026-11-29T11:59:00.000Z", "old"),
      user(at(0)),
      ...skill(at(0, 30), "toolu_s"),
      reply(at(1), "req_1"),
      user(at(2)),
      reply(at(3), "req_2"),
      user(at(4)),
    ]);
    const window: Window = {
      start: "2026-11-29T11:00:00.000Z",
      end: at(4),
      ticket: "12",
      pr: null,
      stage: "refine",
    };
    const events = await sendWith(record(), { windows: [window] });
    const byType = (t: string) => events.filter((e) => e.type === t);

    expect(byType("session.request").map((e) => e.data)).toEqual([
      expect.objectContaining({
        model: "claude-opus-5-5",
        input: 1,
        agent: null,
      }),
      expect.objectContaining({ input: 10, output: 1, agent: null }),
      expect.objectContaining({ input: 10, agent: null }),
    ]);
    expect(
      byType("session.request").every(
        (e) => e.ticket === null && e.stage === null,
      ),
    ).toBe(true);
    expect(byType("session.working")).toEqual([
      expect.objectContaining({
        at: at(4),
        data: { start: FIRST },
        ticket: null,
      }),
    ]);
    expect(byType("run.started").map((e) => e.data)).toEqual([
      { run: "toolu_s", kind: "skill", source: "personal", parent: null },
    ]);
    // The window starts at first seen, not the clock's start before it.
    expect(byType("session.work")).toEqual([
      expect.objectContaining({
        at: at(4),
        ticket: "12",
        stage: "refine",
        session: SESSION,
        repo: "acme/app",
        data: { start: FIRST },
      }),
    ]);
  });

  it("names a window's pull request and no ticket", () => {
    const e = workEvent(
      { start: at(0), end: at(5), ticket: "12", pr: 31, stage: "build" },
      {
        session: SESSION,
        from: FIRST,
        repo: "acme/app",
        ids: telemetryIds,
      },
    );
    expect(e).toMatchObject({ ticket: null, pr: 31 });
    expect(
      workEvent(
        { start: at(5), end: at(5), ticket: "12", pr: null, stage: "build" },
        {
          session: SESSION,
          from: FIRST,
          repo: "acme/app",
          ids: telemetryIds,
        },
      ),
    ).toBeNull();
  });

  it("leaves out a transcript's newest request at a command's send, and sends it at the session's end", async () => {
    write(`${SESSION}.jsonl`, [
      reply(at(1), "req_1"),
      user(at(2)),
      reply(at(3), "req_2"),
    ]);
    const r = record();
    const ids = (events: TelemetryEvent[]) =>
      events.filter((e) => e.type === "session.request").length;
    expect(ids(await sendWith(r))).toBe(1);
    expect(ids(await sendWith(r, { final: true }))).toBe(2);
  });

  it("reads no transcript, and sends nothing, with telemetry off", async () => {
    write(`${SESSION}.jsonl`, [reply(at(1), "req_1"), user(at(2))]);
    const read = vi.fn(() => {
      throw new Error("read");
    });
    const { f, calls } = fakeFetch();
    await sendSession(
      record(),
      {
        env: { ...on(), LUNAMILL_TELEMETRY: "off" },
        windows: [],
        final: true,
      },
      { fetch: f, read },
    );
    expect(read).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("sends a stretch again, under a new ID, once it has grown", async () => {
    const lines = [user(at(0)), reply(at(1), "req_1"), user(at(2))];
    write(`${SESSION}.jsonl`, lines);
    const r = record();
    const first = (await sendWith(r)).filter(
      (e) => e.type === "session.working",
    );
    write(`${SESSION}.jsonl`, [...lines, reply(at(3), "req_2"), user(at(4))]);
    const second = (await sendWith(readRecord(on(), SESSION)!)).filter(
      (e) => e.type === "session.working",
    );
    expect(first.map((e) => e.at)).toEqual([at(2)]);
    expect(second.map((e) => e.at)).toEqual([at(4)]);
    expect(second[0]!.id).not.toBe(first[0]!.id);
  });

  it("marks taken what the app took, and makes again what it rejected or the queue dropped, never twice", async () => {
    write(`${SESSION}.jsonl`, [
      user(at(0)),
      reply(at(1), "req_1"),
      user(at(2)),
      reply(at(3), "req_2"),
      user(at(4)),
    ]);
    const r = record();
    // The app rejects the second event of the batch.
    const first = await sendWith(r, {
      answer: Response.json(
        { accepted: 2, duplicates: 0, rejected: [{ index: 1, reason: "x" }] },
        { status: 202 },
      ),
    });
    const rejected = first[1]!.id;
    const taken = readRecord(on(), SESSION)!.taken;
    expect(taken).toHaveLength(first.length - 1);
    expect(taken).not.toContain(rejected);

    // A send that cannot reach the app leaves its events in the queue; the
    // next send adds none of them again.
    const down = vi.fn(async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    await sendSession(
      readRecord(on(), SESSION)!,
      { env: on(), windows: [], final: false },
      { fetch: down },
    );
    const spool = new Spool(join(dir, "spool"));
    const queued = spool.list().map((q) => q.event.id);
    expect(queued).toEqual([rejected]);
    await sendSession(
      readRecord(on(), SESSION)!,
      { env: on(), windows: [], final: false },
      { fetch: down, send: false },
    );
    expect(spool.list().map((q) => q.event.id)).toEqual([rejected]);

    // The queue drops it: the next send makes it again.
    spool.remove(spool.list().map((q) => q.file));
    spool.saveState({ ...spool.state(), next: 0 });
    const again = await sendWith(readRecord(on(), SESSION)!);
    expect(again.map((e) => e.id)).toEqual([rejected]);
  });

  it("marks nothing taken when the app's answer does not say what it rejected", async () => {
    write(`${SESSION}.jsonl`, [
      user(at(0)),
      reply(at(1), "req_1"),
      user(at(2)),
    ]);

    await sendWith(record(), {
      answer: new Response("accepted", { status: 202 }),
    });

    expect(readRecord(on(), SESSION)!.taken).toEqual([]);
  });

  it("marks taken what lunamill telemetry flush sends from the queue", async () => {
    write(`${SESSION}.jsonl`, [
      user(at(0)),
      reply(at(1), "req_1"),
      user(at(2)),
    ]);
    const down = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const queued = await sendSession(
      record(),
      { env: on(), windows: [], final: false },
      { fetch: down },
    );
    expect(readRecord(on(), SESSION)!.taken).toEqual([]);

    const { f } = fakeFetch(
      Response.json(
        { accepted: queued.length, duplicates: 0, rejected: [] },
        { status: 202 },
      ),
    );
    await run("telemetry", ["flush"], { env: on(), fetch: f, out: () => {} });

    expect(readRecord(on(), SESSION)!.taken.sort()).toEqual(queued.sort());
  });

  it("sends no run that started before first seen", async () => {
    write(`${SESSION}.jsonl`, [
      ...skill("2026-11-29T11:58:00.000Z", "toolu_before"),
      user(at(0)),
      ...skill(at(1), "toolu_after"),
      user(at(2)),
    ]);

    const events = await sendWith(record());

    expect(
      events
        .filter((e) => e.type === "run.started")
        .map((e) => (e.data as { run: string }).run),
    ).toEqual(["toolu_after"]);
  });

  it("counts the working time in an agent's transcript, and no stretch that ended before first seen", async () => {
    write(`${SESSION}.jsonl`, [
      user("2026-11-29T11:00:00.000Z"),
      reply("2026-11-29T11:01:00.000Z", "old"),
      user("2026-11-29T11:02:00.000Z"),
      user(at(10)),
      reply(at(11), "req_1"),
      user(at(12)),
    ]);
    write(`${SESSION}/subagents/agent-a.jsonl`, [
      user(at(30)),
      reply(at(31), "req_a"),
      user(at(32)),
    ]);

    const events = await sendWith(record());

    expect(
      events
        .filter((e) => e.type === "session.working")
        .map((e) => [(e.data as { start: string }).start, e.at]),
    ).toEqual([
      [at(10), at(12)],
      [at(30), at(32)],
    ]);
  });

  it("sends only what is dated from the moment the session sends from, cutting there what spans it", async () => {
    write(`${SESSION}.jsonl`, [
      user(at(0)),
      ...skill(at(1), "toolu_open"),
      reply(at(9), "before"),
      reply(at(10), "on"),
      ...skill(at(12), "toolu_after"),
      reply(at(13), "after"),
      user(at(14)),
    ]);
    const work = { ticket: "12", pr: null, stage: "refine" as const };

    const events = await sendWith(record({ sendsFrom: at(10) }), {
      windows: [
        { ...work, start: at(0), end: at(10) },
        { ...work, start: at(5), end: at(14) },
        { ...work, start: at(5), end: at(14), agent: "toolu_agent" },
        { ...work, start: at(12), end: at(14) },
      ],
    });

    const starts = (type: string, session = SESSION) =>
      events
        .filter((e) => e.type === type && e.session === session)
        .map((e) => [(e.data as { start: string }).start, e.at]);
    expect(
      events.filter((e) => e.type === "session.request").map((e) => e.at),
    ).toEqual([at(10), at(12), at(13)]);
    expect(starts("session.working")).toEqual([[at(10), at(14)]]);
    expect(
      events
        .filter((e) => e.type.startsWith("run."))
        .map((e) => (e.data as { run: string }).run),
    ).toEqual(["toolu_after"]);
    expect(starts("session.work")).toEqual([
      [at(10), at(14)],
      [at(12), at(14)],
    ]);
    expect(
      starts(
        "session.work",
        telemetryIds.agentSessionId(SESSION, "toolu_agent"),
      ),
    ).toEqual([[at(10), at(14)]]);
  });

  it("puts in the queue no event emit drops", async () => {
    write(`${SESSION}.jsonl`, [
      user(at(0)),
      ...skill(at(0, 30), "toolu_s"),
      user(at(2)),
    ]);
    const real = await import("@lunamill-ai/telemetry");
    // As a setting that leaves runs out would have emit do.
    const load = async () => ({
      ...real,
      validateEvent: (e: unknown) =>
        (e as TelemetryEvent).type === "run.started"
          ? ({ ok: false, reason: "left out" } as const)
          : real.validateEvent(e),
    });
    const down = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;

    await sendSession(
      record(),
      { env: on(), windows: [], final: false },
      { fetch: down, load },
    );

    const queued = new Spool(join(dir, "spool"))
      .list()
      .map((q) => q.event.type);
    expect(queued).toContain("session.request");
    expect(queued).not.toContain("run.started");
  });

  it("sends the requests and stretches when the runs cannot be read, and says why", () => {
    const text = [
      user(at(0)),
      ...skill(at(0, 30), "toolu_s"),
      reply(at(1), "req_1"),
      user(at(2)),
    ]
      .map((l) => JSON.stringify(l))
      .join("\n");
    const failed = vi.fn();
    const events = sessionEvents(
      [{ path: "x", text, agent: null, meta: null }],
      {
        session: SESSION,
        repo: null,
        from: FIRST,
        final: true,
        where: { ...whereFor(dir, on()), plugins: null as never },
        ids: telemetryIds,
        failed,
      },
    );
    expect(failed).toHaveBeenCalled();
    expect(events.map((e) => e.type)).toEqual([
      "session.request",
      "session.request",
      "session.working",
    ]);
  });
});

describe("a cloud run's events", () => {
  const STARTED = "2026-11-29T12:00:00.000Z";
  const ENDED = "2026-11-29T12:10:00.000Z";
  const request = (id: string, input: number) => ({
    id,
    at: "2026-11-29T12:05:00.000Z",
    agent: null,
    model: "claude-opus-5-5",
    input,
    output: 2,
    cacheRead: 3,
    cacheWrite5m: 4,
    cacheWrite1h: 5,
    usd: 0.5,
  });
  const usage = (over: Partial<CloudUsage> = {}): CloudUsage => ({
    session: "s1",
    started: STARTED,
    ended: ENDED,
    requests: [request("11111111-1111-5111-8111-111111111111", 1)],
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
    claude: [
      {
        model: "claude-opus-5-5",
        input: 1,
        output: 2,
        cacheRead: 3,
        cacheWrite: 9,
      },
    ],
    ...over,
  });
  const BUILD = {
    kind: "build",
    repository: "acme/app",
    ticket: "12",
  } as const;
  const made = (
    left: CloudUsage | null,
    o: { pull: number | null; opened: boolean } = { pull: 7, opened: true },
    run: Parameters<typeof runEvents>[0] = BUILD,
  ) =>
    runEvents(
      run,
      { cost: { session: "s1", ms: 60000 }, usage: left },
      { ...o, outcome: "pr" },
      telemetryIds,
    );

  it("records each request, the run's working time and window, each skill's run, the ticket of the pull request it opened, and how it ended", () => {
    const { events, notes } = made(usage());

    expect(notes).toEqual([]);
    expect(events.map((e) => e.type)).toEqual([
      "session.request",
      "session.working",
      "session.work",
      "run.started",
      "run.ended",
      "pr.ticket",
      "stage.ended",
    ]);
    for (const e of events)
      expect(e).toMatchObject({ repo: "acme/app", session: "s1" });
    // Only the window, and what is sent as today, says what the run was for.
    expect(events.map((e) => [e.ticket, e.pr, e.stage])).toEqual([
      [null, null, null],
      [null, null, null],
      [null, 7, "build"],
      [null, null, null],
      [null, null, null],
      ["12", 7, "build"],
      [null, 7, "build"],
    ]);
    expect(events[0]).toMatchObject({
      id: "11111111-1111-5111-8111-111111111111",
      at: "2026-11-29T12:05:00.000Z",
      data: {
        model: "claude-opus-5-5",
        input: 1,
        output: 2,
        cacheRead: 3,
        cacheWrite5m: 4,
        cacheWrite1h: 5,
        usd: 0.5,
        agent: null,
      },
    });
    expect(events[1]).toMatchObject({
      id: telemetryIds.workingId("s1", STARTED, ENDED),
      at: ENDED,
      data: { start: STARTED },
    });
    expect(events[2]).toMatchObject({
      id: telemetryIds.workId("s1", STARTED),
      at: ENDED,
      data: { start: STARTED },
    });
    expect(events[3]!.data).toEqual({
      run: "toolu_b",
      kind: "skill",
      name: "lunamill-build",
      source: "lunamill",
      parent: null,
    });
    expect(events[4]).toMatchObject({
      at: "2026-11-29T12:09:00.000Z",
      data: { run: "toolu_b", ended: "exact" },
    });
    expect(events[6]!.data).toEqual({ outcome: "pr", ms: 60000 });
  });

  it("builds the recorded pull request's working time and windows from its cloud runs", () => {
    const RUNS = [
      [
        "build",
        "47711d58-698f-4511-93b0-bbbfea63c1e9",
        "00:27:51.095",
        "01:08:09.263",
      ],
      [
        "review",
        "633b0bad-7111-46dc-ab93-4da8b2c5d96f",
        "01:14:23.764",
        "01:16:44.143",
      ],
      [
        "answer",
        "511b167b-b1e3-42a1-aa74-68b23cb7aefa",
        "01:19:00.024",
        "01:26:15.780",
      ],
      [
        "review",
        "dd4e5992-03f5-4b6b-bae9-a578dc151a68",
        "01:28:41.876",
        "01:29:22.551",
      ],
      [
        "review",
        "848c0a6c-9f0c-41ed-8cc5-c065b9311578",
        "02:34:52.288",
        "02:36:29.912",
      ],
    ] as const;
    const recorded = JSON.parse(
      readFileSync(
        new URL(
          "../packages/telemetry/fixtures/pull-requests.json",
          import.meta.url,
        ),
        "utf8",
      ),
    ).find((f: { pr: number }) => f.pr === 222);
    const at = (time: string) => `2026-12-24T${time}Z`;
    expect(
      RUNS.flatMap(([kind, session, started, ended]) =>
        made(
          usage({ session, started: at(started), ended: at(ended), runs: [] }),
          { pull: 222, opened: false },
          { kind, repository: "lunamill-ai/lunamill", ticket: "219" },
        ).events.filter(
          (e) => e.type === "session.working" || e.type === "session.work",
        ),
      ),
    ).toEqual(recorded.session);
  });

  it("names the run's ticket on the window of a run with no pull request, and its kind as the stage", () => {
    const { events } = made(
      usage(),
      { pull: null, opened: false },
      { kind: "answer", repository: "acme/app", ticket: "12" },
    );
    expect(
      events
        .filter((e) => e.type === "session.work" || e.type === "stage.ended")
        .map((e) => [e.type, e.ticket, e.pr, e.stage]),
    ).toEqual([
      ["session.work", "12", null, "answer"],
      ["stage.ended", "12", null, "answer"],
    ]);
  });

  it("states no ticket for a pull request the run answers and did not open", () => {
    const { events } = made(usage(), { pull: 7, opened: false });
    expect(events.filter((e) => e.type === "pr.ticket")).toEqual([]);
  });

  it("sends one total for each model from Claude Code's own, and says so, when the transcripts gave no request", () => {
    const { events, notes } = made(usage({ requests: [], runs: [] }));

    expect(notes).toEqual([
      "? This run's transcripts could not be read: its usage is sent as one total for each model.",
    ]);
    expect(events.filter((e) => e.type === "session.request")).toEqual([]);
    expect(events.filter((e) => e.type === "session.usage")).toEqual([
      expect.objectContaining({
        pr: 7,
        stage: "build",
        data: {
          model: "claude-opus-5-5",
          input: 1,
          cacheWrite5m: 9,
          cacheWrite1h: 0,
          cacheRead: 3,
          output: 2,
        },
      }),
    ]);
  });

  it("says when the transcripts' tokens and Claude Code's own totals differ, and sends the transcripts' usage", () => {
    const { events, notes } = made(
      usage({
        requests: [request("11111111-1111-5111-8111-111111111111", 1_204_317)],
        claude: [
          {
            model: "claude-opus-5-5",
            input: 1_310_863,
            output: 2,
            cacheRead: 3,
            cacheWrite: 9,
          },
        ],
      }),
    );

    expect(notes).toEqual([
      "? This run's transcripts and Claude Code's own totals differ: 1,204,331 tokens against 1,310,877. Its usage on app.lunamill.ai may be wrong.",
    ]);
    expect(events.filter((e) => e.type === "session.usage")).toEqual([]);
    expect(
      events.find((e) => e.type === "session.request")!.data,
    ).toMatchObject({ input: 1_204_317 });
  });

  it("adds every model's totals up before it compares, and sends a total for each when no request was read", () => {
    const haiku = {
      model: "claude-haiku-5-5",
      input: 100,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    };
    const opus = usage().claude[0]!;
    // One request of 115 tokens, against 15 on one model and 100 on another.
    const whole = made(
      usage({
        requests: [request("11111111-1111-5111-8111-111111111111", 101)],
        claude: [opus, haiku],
      }),
    );
    expect(whole.notes).toEqual([]);

    const none = made(usage({ requests: [], claude: [opus, haiku] }));
    expect(
      none.events
        .filter((e) => e.type === "session.usage")
        .map((e) => (e.data as { model: string }).model),
    ).toEqual(["claude-opus-5-5", "claude-haiku-5-5"]);
  });

  it("compares nothing when the session left no last word", () => {
    expect(made(usage({ claude: [] })).notes).toEqual([]);
  });

  it("sends the run's end alone when the Session job left nothing", () => {
    const { events, notes } = made(null, { pull: null, opened: false });
    expect(events.map((e) => e.type)).toEqual(["stage.ended"]);
    expect(notes).toEqual([]);
  });
});

describe("the skills hash", () => {
  it("is null with no skills, rules, or agents", () => {
    expect(skillsHash(dir)).toBeNull();
  });

  it("changes when a skill changes", async () => {
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(join(dir, ".claude/skills/build"), { recursive: true });
    writeFileSync(join(dir, ".claude/skills/build/SKILL.md"), "one");
    const first = skillsHash(dir);
    writeFileSync(join(dir, ".claude/skills/build/SKILL.md"), "two");
    expect(first).toMatch(/^[0-9a-f]{12}$/);
    expect(skillsHash(dir)).not.toBe(first);
  });

  it("changes when the rules in .lunamill/ change", async () => {
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(join(dir, ".lunamill"), { recursive: true });
    writeFileSync(join(dir, ".lunamill/rules.md"), "one");
    const first = skillsHash(dir);
    writeFileSync(join(dir, ".lunamill/rules.md"), "two");
    expect(first).toMatch(/^[0-9a-f]{12}$/);
    expect(skillsHash(dir)).not.toBe(first);
  });
});

describe("lunamill login and logout", () => {
  const io = () => {
    const out: string[] = [];
    const err: string[] = [];
    return {
      out,
      err,
      deps: {
        env,
        sleep: async () => {},
        now: () => 0,
        out: (l: string) => out.push(l),
        err: (l: string) => err.push(l),
      },
    };
  };
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status });

  it("keeps the key the device flow gives, where a session cannot read it", async () => {
    const { out, deps } = io();
    const { f, calls } = fakeFetch(
      json(200, {
        device_code: "dev",
        user_code: "ABCD-EFGH",
        verification_uri: "https://app.test/activate",
        interval: 1,
      }),
      json(400, { error: "authorization_pending" }),
      json(200, { key: "lmk_new", login: "davidbyoung" }),
    );
    expect(await run("login", [], { ...deps, fetch: f })).toBe(0);
    expect(calls.map((c) => c.url)).toEqual([
      "http://api.test/v1/device/code",
      "http://api.test/v1/device/token",
      "http://api.test/v1/device/token",
    ]);
    expect(out).toEqual([
      "Open https://app.test/activate and confirm the code ABCD-EFGH.",
      "✓ Signed in as davidbyoung. This machine now sends its usage to api.test.",
      "Once a session ends, its usage shows on your dashboard: https://app.lunamill.ai",
    ]);
    const file = readFileSync(
      join(dir, "config/lunamill/credentials.yaml"),
      "utf8",
    );
    expect(file).toContain(apiHost(env));
    expect(file).toContain("lmk_new");
    expect(recording(env)).toBe(true);
  });

  it("says the service is not open, and keeps nothing", async () => {
    const { err, deps } = io();
    const { f } = fakeFetch(
      json(200, {
        device_code: "dev",
        user_code: "X",
        verification_uri: "u",
      }),
      json(403, { error: "access_denied", message: "Not open yet." }),
    );
    expect(await run("login", [], { ...deps, fetch: f })).toBe(1);
    expect(err).toEqual(["✗ Not open yet."]);
    expect(recording(env)).toBe(false);
  });

  const started = () =>
    json(200, {
      device_code: "dev",
      user_code: "ABCD-EFGH",
      verification_uri: "https://app.test/activate",
    });
  const opened =
    "Open https://app.test/activate and confirm the code ABCD-EFGH.";
  const offline = () => new TypeError("fetch failed");
  const timedOut = () =>
    new DOMException(
      "The operation was aborted due to timeout",
      "TimeoutError",
    );

  it.each([
    ["the request for a code fails", () => [offline()], []],
    ["the request for a code times out", () => [timedOut()], []],
    ["a request fails while it waits", () => [started(), offline()], [opened]],
    [
      "a request times out while it waits",
      () => [started(), timedOut()],
      [opened],
    ],
  ])(
    "says lunamill.ai can't be reached, and stops, when %s",
    async (_, answers, printed) => {
      const { out, err, deps } = io();
      const { f, calls } = fakeFetch(...answers());
      expect(await run("login", [], { ...deps, fetch: f })).toBe(1);
      expect(out).toEqual(printed);
      expect(err).toEqual([
        "✗ Could not reach http://api.test. Check your connection, then run lunamill login again.",
      ]);
      expect(calls).toHaveLength(answers().length);
      expect(recording(env)).toBe(false);
    },
  );

  it("revokes and forgets the key on logout", async () => {
    const { out, deps } = io();
    const login = fakeFetch(
      json(200, { device_code: "d", user_code: "X", verification_uri: "u" }),
      json(200, { key: "lmk_new" }),
    );
    await run("login", [], { ...deps, fetch: login.f });
    expect(out[1]).toBe(
      "✓ Signed in. This machine now sends its usage to api.test.",
    );
    const { f, calls } = fakeFetch(json(200, {}));
    expect(await run("logout", [], { ...deps, fetch: f })).toBe(0);
    expect(calls[0]!.url).toBe("http://api.test/v1/keys/revoke");
    expect(
      (calls[0]!.init.headers as Record<string, string>).authorization,
    ).toBe("Bearer lmk_new");
    expect(recording(env)).toBe(false);
    expect(out.at(-1)).toBe(
      `Signed out of ${apiHost(env)}. This machine sends nothing now.`,
    );
  });

  const MOMENT = "2026-12-24T14:00:03.512Z";
  const credentials = () =>
    parse(
      readFileSync(join(dir, "config/lunamill/credentials.yaml"), "utf8"),
    ) as unknown;
  const kept = (key: string, signedIn: string) => ({
    telemetry: {
      "api.test": {
        LUNAMILL_TELEMETRY_TOKEN: key,
        "signed-in": signedIn,
      },
    },
  });
  const spool = () => new Spool(join(dir, "spool"));
  const wait = (count: number) => {
    for (let i = 0; i < count; i++)
      spool().add(
        event({
          id: `0b6f3d2e-1c4a-4b5e-9f00-${String(i).padStart(12, "0")}`,
        }),
        1,
      );
  };
  /** Signs in as `key` at `moment`, with these answers after the key. */
  const signIn = async (
    key: string,
    moment: string,
    ...after: (Response | Error)[]
  ) => {
    const { out, deps } = io();
    const { f, calls } = fakeFetch(started(), json(200, { key }), ...after);
    const code = await run("login", [], {
      ...deps,
      now: () => Date.parse(moment),
      fetch: f,
    });
    return { code, out, calls };
  };
  const signedInLines = [
    opened,
    "✓ Signed in. This machine now sends its usage to api.test.",
    "Once a session ends, its usage shows on your dashboard: https://app.lunamill.ai",
  ];
  const revoked = (calls: { url: string; init: RequestInit }[]) =>
    calls
      .filter((c) => c.url.endsWith("/v1/keys/revoke"))
      .map((c) => (c.init.headers as Record<string, string>).authorization);

  it("keeps when it got the key beside it, in place of an earlier sign-in's", async () => {
    await signIn("lmk_1", "2026-12-20T09:00:00.000Z");
    expect(credentials()).toEqual(kept("lmk_1", "2026-12-20T09:00:00.000Z"));
    await signIn("lmk_2", MOMENT);
    expect(credentials()).toEqual(kept("lmk_2", MOMENT));
  });

  it.each([
    ["can't be reached", () => [offline()]],
    ["starts no sign-in", () => [json(500, {})]],
    [
      "refuses the account",
      () => [started(), json(403, { error: "access_denied" })],
    ],
    [
      "says the code expired",
      () => [started(), json(400, { error: "expired_token" })],
    ],
    ["answers with another error", () => [started(), json(500, {})]],
  ])(
    "leaves an earlier key, its moment, and what waits as they were when lunamill.ai %s",
    async (_, answers) => {
      await signIn("lmk_1", MOMENT);
      wait(2);
      const { deps } = io();
      const { f, calls } = fakeFetch(...answers());

      expect(await run("login", [], { ...deps, fetch: f })).toBe(1);

      expect(credentials()).toEqual(kept("lmk_1", MOMENT));
      expect(spool().list()).toHaveLength(2);
      expect(revoked(calls)).toEqual([]);
    },
  );

  it("drops what waits when it gets a key, and says nothing about it", async () => {
    wait(2);
    const { out } = await signIn("lmk_1", MOMENT);
    expect(out).toEqual(signedInLines);
    expect(spool().list()).toEqual([]);
  });

  it("drops what a running session adds until the new key is kept", async () => {
    const { deps } = io();
    const { f } = fakeFetch(started(), json(200, { key: "lmk_1" }));
    await run("login", [], {
      ...deps,
      // The last reading is the sign-in's moment, just before the key is kept.
      now: () => {
        spool().add(event(), 1);
        return 0;
      },
      fetch: f,
    });
    expect(spool().list()).toEqual([]);
  });

  it.each([
    [14, " Dropped 14 events that were waiting."],
    [1, " Dropped 1 event that was waiting."],
    [0, ""],
  ])("signs out with %i waiting, and drops them", async (count, dropped) => {
    await signIn("lmk_1", MOMENT);
    wait(count);
    const { out, deps } = io();

    await run("logout", [], { ...deps, fetch: fakeFetch().f });

    expect(out).toEqual([
      `Signed out of api.test. This machine sends nothing now.${dropped}`,
    ]);
    expect(credentials()).toEqual({});
    expect(spool().list()).toEqual([]);
  });

  it("drops nothing on a machine that is not signed in", async () => {
    wait(2);
    const { out, deps } = io();
    const { f, calls } = fakeFetch();

    await run("logout", [], { ...deps, fetch: f });

    expect(out).toEqual(["This machine was not signed in to api.test."]);
    expect(spool().list()).toHaveLength(2);
    expect(calls).toEqual([]);
  });

  describe("after a send that failed", () => {
    /** Leaves an event waiting, and a next try an hour from MOMENT. */
    const failed = async () => {
      await signIn("lmk_1", "2026-12-20T09:00:00.000Z");
      await emit(event(), {
        env,
        now: () => Date.parse(MOMENT),
        fetch: fakeFetch(
          new Response(null, {
            status: 503,
            headers: { "retry-after": "3600" },
          }),
        ).f,
      });
    };
    const status = async () => {
      const { out, deps } = io();
      await run("telemetry", ["status"], {
        ...deps,
        now: () => Date.parse(MOMENT),
      });
      return out;
    };

    it("shows no last error or next try once it has signed in again, and sends at once", async () => {
      await failed();
      expect((await status()).slice(2)).toEqual([
        "Last error: http://api.test answered 503.",
        "Next try: 2026-12-24T15:00:03.512Z.",
      ]);

      await signIn("lmk_2", MOMENT);

      expect(await status()).toEqual([
        "On: sending to http://api.test, with the key from lunamill login.",
        "Waiting to send: 0 events.",
      ]);
      const { f, calls } = fakeFetch();
      await emit(event(), { env, now: () => Date.parse(MOMENT), fetch: f });
      expect(calls).toHaveLength(1);
    });

    it("shows no last error or next try once it has signed out", async () => {
      await failed();
      const { deps } = io();
      await run("logout", [], { ...deps, fetch: fakeFetch().f });
      expect(await status()).toEqual([
        "Off: no key. Run lunamill login.",
        "Waiting to send: 0 events.",
      ]);
    });
  });

  it("revokes the earlier key once it has the new one, and says nothing about it", async () => {
    await signIn("lmk_1", MOMENT);
    let atRevoke: unknown;
    const { f, calls } = fakeFetch(started(), json(200, { key: "lmk_2" }));
    const { out, deps } = io();

    await run("login", [], {
      ...deps,
      now: () => Date.parse(MOMENT),
      fetch: (async (url: string, init: RequestInit) => {
        if (url.endsWith("/revoke")) atRevoke = credentials();
        return f(url, init);
      }) as unknown as typeof fetch,
    });

    expect(revoked(calls)).toEqual(["Bearer lmk_1"]);
    expect(atRevoke).toEqual(kept("lmk_2", MOMENT));
    expect(out).toEqual(signedInLines);
  });

  it.each([
    ["can't be reached", () => offline()],
    ["refuses", () => json(500, {})],
  ])(
    "stays signed in when lunamill.ai %s for the earlier key",
    async (_, answer) => {
      await signIn("lmk_1", MOMENT);
      const again = await signIn("lmk_2", MOMENT, answer());
      expect(revoked(again.calls)).toEqual(["Bearer lmk_1"]);
      expect(again).toMatchObject({ code: 0, out: signedInLines });
      expect(credentials()).toEqual(kept("lmk_2", MOMENT));
    },
  );

  it("revokes nothing on a first sign-in, a key in the environment included", async () => {
    expect(revoked((await signIn("lmk_1", MOMENT)).calls)).toEqual([]);
    rmSync(join(dir, "config"), { recursive: true });
    env.LUNAMILL_TELEMETRY_TOKEN = "lmk_env";
    expect(revoked((await signIn("lmk_2", MOMENT)).calls)).toEqual([]);
  });

  it("shows what waits, and says why it is off", async () => {
    const { out, deps } = io();
    new Spool(join(dir, "spool")).add(event(), 1);
    expect(await run("telemetry", ["status"], deps)).toBe(0);
    expect(out.slice(0, 2)).toEqual([
      "Off: no key. Run lunamill login.",
      "Waiting to send: 1 event.",
    ]);
    expect(await run("telemetry", ["show"], deps)).toBe(0);
    expect(JSON.parse(out.at(-1)!)).toEqual(event());
  });
});

describe("how many events a line counts", () => {
  const on = () => ({ ...env, LUNAMILL_TELEMETRY_TOKEN: "lmk_secret_1" });
  const wait = (count: number) => {
    const spool = new Spool(join(dir, "spool"));
    for (let i = 0; i < count; i++)
      spool.add(
        event({
          id: `0b6f3d2e-1c4a-4b5e-9f00-${String(i).padStart(12, "0")}`,
        }),
        1,
      );
  };
  const printed = async (command: string) => {
    const out: string[] = [];
    await run("telemetry", [command], {
      env: on(),
      fetch: fakeFetch().f,
      now: () => 0,
      out: (l: string) => out.push(l),
    });
    return out;
  };

  it.each([
    [0, "Waiting to send: 0 events."],
    [1, "Waiting to send: 1 event."],
    [14, "Waiting to send: 14 events."],
  ])("status, with %i waiting", async (count, line) => {
    wait(count);
    expect(await printed("status")).toContain(line);
  });

  it.each([
    [1, "Sent 1 event."],
    [14, "Sent 14 events."],
  ])("flush, sending %i", async (count, line) => {
    wait(count);
    expect(await printed("flush")).toEqual([line]);
  });
});

describe("a key from the device flow", () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status });
  const started = (over: Record<string, unknown> = {}) =>
    json(200, {
      device_code: "dev",
      user_code: "WDJB-MJHT",
      verification_uri: "https://app.test/activate",
      verification_uri_complete: "https://app.test/activate?code=WDJB-MJHT",
      interval: 1,
      expires_in: 900,
      ...over,
    });
  const ask = async (...answers: Response[]) => {
    const { f, calls } = fakeFetch(...answers);
    const waits: number[] = [];
    const shown: unknown[] = [];
    let now = 0;
    const outcome = await requestKey(
      {
        env,
        fetch: f,
        now: () => now,
        sleep: async (ms) => {
          waits.push(ms);
          now += ms;
        },
      },
      "GitHub Actions: acme",
      (s) => shown.push(s),
    );
    return { outcome, calls, waits, shown };
  };

  it("names the key as it is asked to, and gives the key and who confirmed it", async () => {
    const { outcome, calls, shown } = await ask(
      started(),
      json(400, { error: "authorization_pending" }),
      json(200, { key: "lmk_ci", login: "dyoung" }),
    );
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      client: "lunamill",
      name: "GitHub Actions: acme",
    });
    expect(shown).toEqual([
      {
        address: "https://app.test/activate?code=WDJB-MJHT",
        code: "WDJB-MJHT",
        minutes: 15,
      },
    ]);
    expect(outcome).toEqual({ state: "key", key: "lmk_ci", login: "dyoung" });
  });

  it("gives no login when the service names none", async () => {
    const { outcome } = await ask(started(), json(200, { key: "lmk_ci" }));
    expect(outcome).toEqual({ state: "key", key: "lmk_ci", login: null });
  });

  it("waits five seconds longer each time it is told to slow down", async () => {
    const { waits } = await ask(
      started(),
      json(400, { error: "slow_down" }),
      json(200, { key: "lmk_ci" }),
    );
    expect(waits).toEqual([1000, 6000]);
  });

  it("says the code expired, when the service says so or its time runs out", async () => {
    expect(
      (await ask(started(), json(400, { error: "expired_token" }))).outcome,
    ).toEqual({ state: "expired" });
    const pending = Array.from({ length: 5 }, () =>
      json(400, { error: "authorization_pending" }),
    );
    expect((await ask(started({ expires_in: 3 }), ...pending)).outcome).toEqual(
      { state: "expired" },
    );
  });

  it("gives the service's own message when it refuses, or none", async () => {
    expect(
      (
        await ask(
          started(),
          json(403, { error: "access_denied", message: "Not open yet." }),
        )
      ).outcome,
    ).toEqual({ state: "refused", message: "Not open yet." });
    expect(
      (await ask(started(), json(403, { error: "access_denied" }))).outcome,
    ).toEqual({ state: "refused", message: null });
  });

  it("says why, when the service starts no sign-in or answers with an error it names no message for", async () => {
    expect((await ask(json(503, { error: "unavailable" }))).outcome).toEqual({
      state: "failed",
      step: "start",
      reason: "503, unavailable",
    });
    expect(
      (await ask(started(), json(500, { error: "server_error" }))).outcome,
    ).toEqual({ state: "failed", step: "token", reason: "500, server_error" });
  });
});

describe("an event that is not recorded", () => {
  const KEY = "lmk_secret_1";
  const on = () => ({ ...env, LUNAMILL_TELEMETRY_TOKEN: KEY });
  const missing = () => {
    const error = new Error(
      "Cannot find package '@lunamill-ai/telemetry' imported from /x/emit.mts",
    ) as Error & { code: string };
    error.code = "ERR_MODULE_NOT_FOUND";
    return error;
  };
  const failing = () => vi.fn(async () => Promise.reject(missing()));
  const status = async (over: Record<string, unknown> = {}) => {
    const out: string[] = [];
    await run("telemetry", ["status"], {
      env: on(),
      now: () => 0,
      out: (l: string) => out.push(l),
      err: () => {},
      ...over,
    });
    return out;
  };
  const claimed = { type: "ticket.status", data: { to: "claimed" } } as const;

  it("says so in status when the telemetry package cannot be loaded", async () => {
    const { f, calls } = fakeFetch();
    const sent = await emit(claimed, { env: on(), fetch: f, load: failing() });
    expect(sent).toMatchObject({ state: "failed" });
    expect(calls).toEqual([]);
    expect((await status())[0]).toBe(
      "On, but the last event was not recorded: Cannot find package '@lunamill-ai/telemetry' imported from /x/emit.mts.",
    );
  });

  it("says so in status when a transcript cannot be read", async () => {
    repositoryAt(dir);
    const config = join(dir, "claude");
    fs.mkdirSync(join(config, "projects", "p", "s1.jsonl"), {
      recursive: true,
    });
    await machineSessions({ ...on(), CLAUDE_CONFIG_DIR: config }).send(
      "s1",
      "acme/app",
      [],
    );
    expect((await status())[0]).toMatch(
      /^On, but the last event was not recorded: EISDIR: .*\.$/,
    );
  });

  it("names the package and the fix before anything tried to record", async () => {
    expect(await status({ load: failing() })).toEqual([
      "On, but @lunamill-ai/telemetry can't be loaded, so no event is recorded. Run npm ci in the Lunamill checkout, or reinstall Lunamill.",
      "Waiting to send: 0 events.",
    ]);
  });

  const failWith = async (message: string) =>
    emit(claimed, {
      env: on(),
      fetch: fakeFetch().f,
      load: async () => Promise.reject(new Error(message)),
    });

  it("keeps the first line of the reason, without the key or its periods", async () => {
    await failWith(`bad ${KEY}..\nsecond line`);
    expect((await status())[0]).toBe(
      "On, but the last event was not recorded: bad [key].",
    );
  });

  it("cuts the reason to 200 characters", async () => {
    await failWith("x".repeat(300));
    expect((await status())[0]).toBe(
      `On, but the last event was not recorded: ${"x".repeat(200)}.`,
    );
  });

  it("replaces the key before it cuts the reason", async () => {
    await failWith(`${"x".repeat(194)}${KEY} and more`);
    expect((await status())[0]).not.toContain(KEY.slice(0, 6));
  });

  it("clears when the next event is recorded, even if its send fails", async () => {
    await emit(claimed, { env: on(), fetch: fakeFetch().f, load: failing() });
    const { f } = fakeFetch(new TypeError("fetch failed"));
    await emit(claimed, { env: on(), fetch: f });
    expect((await status())[0]).toBe(
      "On: sending to http://api.test, with the key from LUNAMILL_TELEMETRY_TOKEN.",
    );
  });

  it("shows a failed send as Last error, not as not recorded", async () => {
    const { f } = fakeFetch(new TypeError("fetch failed"));
    await emit(claimed, { env: on(), fetch: f });
    const out = await status();
    expect(out[0]).toMatch(/^On: sending to/);
    expect(out).toContain(
      "Last error: could not reach http://api.test: fetch failed.",
    );
  });

  it("shows a refused event as a Refused line, and sends the rest", async () => {
    const { f, calls } = fakeFetch();
    const sent = await emit(
      [claimed, { type: "ticket.status", data: {} as never }],
      { env: on(), fetch: f },
    );
    expect(sent).toEqual({
      state: "failed",
      reason: "ticket.status: data.to is missing",
      sent: 1,
    });
    expect(sentEvents(calls[0]!.init)).toHaveLength(1);
    const out = await status();
    expect(out.slice(0, 2)).toEqual([
      "On: sending to http://api.test, with the key from LUNAMILL_TELEMETRY_TOKEN.",
      "Refused: ticket.status: data.to is missing.",
    ]);
    expect(out.some((l) => l.startsWith("Last error:"))).toBe(false);
  });

  it("keeps a refused type until an event of that type is recorded", async () => {
    const send = (e: Parameters<typeof emit>[0]) =>
      emit(e, { env: on(), fetch: fakeFetch().f });
    await send({ type: "session.active", data: {} as never });
    await send(claimed);
    expect(await status()).toContain(
      "Refused: session.active: data.ms is missing.",
    );
    await send({ type: "session.active", data: { ms: 5 } });
    expect((await status()).some((l) => l.startsWith("Refused:"))).toBe(false);
  });

  it("keeps each refused type on a line of its own, in order", async () => {
    await emit(
      { type: "ticket.status", data: {} as never },
      { env: on(), send: false },
    );
    await emit(
      { type: "session.active", data: {} as never },
      { env: on(), send: false },
    );
    expect((await status()).filter((l) => l.startsWith("Refused:"))).toEqual([
      "Refused: session.active: data.ms is missing.",
      "Refused: ticket.status: data.to is missing.",
    ]);
  });

  it("shows no Refused line when the package can't be loaded", async () => {
    await emit(
      { type: "session.active", data: {} as never },
      { env: on(), send: false },
    );
    expect(
      (await status({ load: failing() })).some((l) => l.startsWith("Refused:")),
    ).toBe(false);
  });

  it("is not cleared by a send", async () => {
    await emit(claimed, { env: on(), fetch: fakeFetch().f, load: failing() });
    new Spool(join(dir, "spool")).add(event(), 1);
    const { f, calls } = fakeFetch();
    expect(
      await run("telemetry", ["flush"], { env: on(), fetch: f, out: () => {} }),
    ).toBe(0);
    expect(calls).toHaveLength(1);
    expect((await status())[0]).toMatch(
      /^On, but the last event was not recorded: Cannot find/,
    );
  });

  it.each([
    ["no key", () => env],
    ["telemetry off", () => ({ ...on(), LUNAMILL_TELEMETRY: "off" })],
  ])("loads and writes nothing with %s", async (_, given) => {
    const load = failing();
    expect(await emit(claimed, { env: given(), load })).toBeNull();
    await recordRun(
      dir,
      { kind: "build", repository: "acme/app", ticket: "12" },
      { pull: null, opened: false, outcome: "nothing" },
      given(),
      { load },
    );
    await status({ env: given(), load });
    expect(load).not.toHaveBeenCalled();
    expect(() => readdirSync(join(dir, "spool"))).toThrow();
  });

  it("gives Publish the reason a cloud run's events were not recorded", async () => {
    expect(
      await recordRun(
        dir,
        { kind: "build", repository: "acme/app", ticket: "12" },
        { pull: null, opened: false, outcome: "nothing" },
        on(),
        { load: failing() },
      ),
    ).toEqual([
      "Usage not sent: Cannot find package '@lunamill-ai/telemetry' imported from /x/emit.mts.",
    ]);
  });

  it("sends and saves nothing for a cloud run whose secret is set to nothing, as GitHub passes one that is not set", async () => {
    const { f, calls } = fakeFetch();
    expect(
      await recordRun(
        dir,
        { kind: "build", repository: "acme/app", ticket: "12" },
        { pull: 7, opened: true, outcome: "pr" },
        { ...env, LUNAMILL_TELEMETRY_TOKEN: "" },
        { fetch: f },
      ),
    ).toEqual([]);
    expect(calls).toEqual([]);
    expect(fs.existsSync(join(dir, "spool"))).toBe(false);
  });

  it("gives Publish the reason when the run's cost cannot be read", async () => {
    fs.mkdirSync(join(dir, "out"));
    fs.writeFileSync(join(dir, "out/cost.json"), "{");
    expect(
      await recordRun(
        dir,
        { kind: "build", repository: "acme/app", ticket: "12" },
        { pull: null, opened: false, outcome: "nothing" },
        on(),
        { fetch: fakeFetch().f },
      ),
    ).toEqual([expect.stringMatching(/^Usage not sent: .*JSON.*\.$/)]);
  });

  it("gives Publish nothing when the run's events were sent", async () => {
    expect(
      await recordRun(
        dir,
        { kind: "build", repository: "acme/app", ticket: "12" },
        { pull: null, opened: false, outcome: "nothing" },
        on(),
        { fetch: fakeFetch().f },
      ),
    ).toEqual([]);
  });

  describe("a cloud run whose send fails", () => {
    const BUILD = {
      kind: "build",
      repository: "acme/app",
      ticket: "12",
    } as const;
    const left = () => {
      fs.mkdirSync(join(dir, "out"), { recursive: true });
      fs.writeFileSync(
        join(dir, "out/usage.json"),
        JSON.stringify({
          session: "s1",
          started: "2026-11-29T12:00:00.000Z",
          ended: "2026-11-29T12:10:00.000Z",
          requests: [],
          runs: [
            {
              run: "toolu_b",
              kind: "skill",
              name: "lunamill-build",
              source: "lunamill",
              parent: null,
              at: "2026-11-29T12:01:00.000Z",
              ends: [],
            },
          ],
          claude: [],
        }),
      );
    };
    const kept = () =>
      JSON.parse(
        fs.readFileSync(join(dir, "unsent/events.json"), "utf8"),
      ) as TelemetryEvent[];
    const record = (deps: Parameters<typeof recordRun>[4]) =>
      recordRun(
        dir,
        BUILD,
        { pull: null, opened: false, outcome: "nothing" },
        on(),
        deps,
      );

    it("says why, and keeps the events as they were made, IDs included, for the run to hold", async () => {
      left();
      expect(
        await record({
          fetch: fakeFetch(new Response(null, { status: 503 })).f,
        }),
      ).toEqual(["Usage not sent: http://api.test answered 503."]);

      const events = kept();
      expect(events.map((e) => e.type).sort()).toEqual([
        "run.started",
        "session.work",
        "session.working",
        "stage.ended",
      ]);
      expect(events.find((e) => e.type === "session.work")).toMatchObject({
        id: telemetryIds.workId("s1", "2026-11-29T12:00:00.000Z"),
        v: SCHEMA_VERSION,
        where: "local",
        ticket: "12",
      });
    });

    it("still says what the transcripts did not give", async () => {
      left();
      const file = join(dir, "out/usage.json");
      fs.writeFileSync(
        file,
        JSON.stringify({
          ...JSON.parse(fs.readFileSync(file, "utf8")),
          claude: [
            {
              model: "claude-opus-5-5",
              input: 1,
              output: 2,
              cacheRead: 3,
              cacheWrite: 4,
            },
          ],
        }),
      );
      expect(
        await record({
          fetch: fakeFetch(new Response(null, { status: 503 })).f,
        }),
      ).toEqual([
        "? This run's transcripts could not be read: its usage is sent as one total for each model.",
        "Usage not sent: http://api.test answered 503.",
      ]);
    });

    it("keeps no file when the send is taken", async () => {
      left();
      expect(await record({ fetch: fakeFetch().f })).toEqual([]);
      expect(fs.existsSync(join(dir, "unsent"))).toBe(false);
    });

    it("keeps an event emit dropped out of the queue and the kept file alike", async () => {
      left();
      const real = await import("@lunamill-ai/telemetry");
      // As a setting that leaves runs out would have emit do.
      const load = async () => ({
        ...real,
        validateEvent: (e: unknown) =>
          (e as TelemetryEvent).type === "run.started"
            ? ({ ok: false, reason: "left out" } as const)
            : real.validateEvent(e),
      });
      await record({
        fetch: fakeFetch(new Response(null, { status: 503 })).f,
        load,
      });

      expect(kept().map((e) => e.type)).not.toContain("run.started");
      expect(
        new Spool(join(dir, "spool")).list().map((q) => q.event.type),
      ).not.toContain("run.started");
      expect(kept()).toHaveLength(3);
    });
  });
});
