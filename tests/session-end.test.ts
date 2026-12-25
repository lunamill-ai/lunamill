import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TelemetryEvent } from "@lunamill-ai/telemetry";
import { writeCredential } from "../src/lib/credentials.mts";
import { main, recordOf, type Deps } from "../src/session-end.mts";
import { record as recordEvent } from "../src/telemetry/record.mts";
import { repositorySays } from "../src/telemetry/settings.mts";
import {
  freshRecord,
  machineSessions,
  readingOf,
  runsReading,
  type Sessions,
  type Window,
} from "../src/telemetry/session-send.mts";
import { Spool } from "../src/telemetry/spool.mts";
import {
  readRecord,
  recordsDir,
  writeRecord,
  type SessionRecord,
} from "../src/telemetry/sessions.mts";
import {
  loseLock,
  repositoryAt,
  setTelemetry,
  worktreeOf,
} from "./telemetry-repository";

// Passes through, so a test can count the configs a sweep reads.
vi.mock("../src/telemetry/settings.mts", async (original) => {
  const real = await original<typeof import("../src/telemetry/settings.mts")>();
  return { ...real, repositorySays: vi.fn(real.repositorySays) };
});

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

let dir: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "session-end-"));
  env = {
    XDG_CONFIG_HOME: join(dir, "config"),
    LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool"),
    LUNAMILL_TELEMETRY_URL: "http://api.test",
    LUNAMILL_TELEMETRY_TOKEN: "lmk_1",
    CLAUDE_CONFIG_DIR: join(dir, "claude"),
  };
  // The test runner turns telemetry off for every other test.
  vi.stubEnv("LUNAMILL_TELEMETRY", "");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const transcriptOf = (session: string) =>
  join(dir, "claude", "projects", "p", `${session}.jsonl`);
const clockOf = (session: string) => join(dir, `clock-${session}`);

/** A transcript of one request, answered, whose files were last written
 * `ago` before now. */
function transcript(session: string, last: string, ago = 0) {
  const path = transcriptOf(session);
  mkdirSync(join(dir, "claude", "projects", "p"), { recursive: true });
  writeFileSync(
    path,
    [
      {
        type: "assistant",
        timestamp: "2026-11-29T12:01:00.000Z",
        requestId: `req_${session}`,
        message: {
          model: "claude-opus-5-5",
          usage: { input_tokens: 10, output_tokens: 1 },
        },
      },
      { type: "user", timestamp: last, message: { content: "ok" } },
    ]
      .map((l) => JSON.stringify(l))
      .join("\n"),
  );
  const t = (Date.now() - ago) / 1000;
  utimesSync(path, t, t);
}

const reply = (id: string, timestamp = "2026-11-29T12:01:00.000Z") => ({
  type: "assistant",
  timestamp,
  requestId: id,
  message: {
    model: "claude-opus-5-5",
    usage: { input_tokens: 10, output_tokens: 1 },
  },
});

/** A `Skill` call and the entry that shows its instructions loaded. */
const skillCall = (id: string, timestamp: string) => [
  {
    type: "assistant",
    timestamp,
    requestId: `req_${id}`,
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
    timestamp,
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

function record(session: string, over: Partial<SessionRecord> = {}) {
  const r: SessionRecord = {
    session,
    transcript: transcriptOf(session),
    root: dir,
    repo: "acme/app",
    clock: clockOf(session),
    firstSeen: "2026-11-29T12:00:00.000Z",
    keyedFrom: "2026-11-29T12:00:00.000Z",
    taken: [],
    ...over,
  };
  writeRecord(env, r);
  return r;
}

const clock = (session: string, c: object) =>
  writeFileSync(clockOf(session), JSON.stringify(c));
const readClock = (session: string) =>
  JSON.parse(readFileSync(clockOf(session), "utf8")) as Record<string, unknown>;

/** A fetch that answers each batch as taken whole, and keeps the events. */
function app(fail: Set<string> = new Set()) {
  const sent: TelemetryEvent[] = [];
  const f = (async (_: string, init: RequestInit) => {
    const events = (
      JSON.parse(gunzipSync(init.body as Buffer).toString()) as {
        events: TelemetryEvent[];
      }
    ).events;
    if (events.some((e) => e.session && fail.has(e.session)))
      throw new Error("offline");
    sent.push(...events);
    return new Response(
      JSON.stringify({
        accepted: events.length,
        duplicates: 0,
        rejected: [],
      }),
      { status: 202 },
    );
  }) as unknown as typeof fetch;
  return { f, sent };
}

function deps(over: Partial<Deps> & { fetch?: typeof fetch } = {}): Deps {
  return {
    env,
    input: JSON.stringify({
      session_id: "s1",
      transcript_path: transcriptOf("s1"),
    }),
    repository: async () => "acme/app",
    now: () => new Date("2026-11-29T13:00:00.000Z"),
    fresh: (session, o) => ({
      session,
      transcript: o.transcript,
      root: dir,
      repo: o.repo,
      clock: clockOf(session),
      firstSeen: o.now,
      taken: [],
    }),
    send: { fetch: over.fetch ?? app().f, cwd: dir },
    ...over,
  };
}

const ofSession = (sent: TelemetryEvent[], session: string, type: string) =>
  sent.filter((e) => e.session === session && e.type === type);

describe("lunamill session-end", () => {
  it("closes the window at the last entry, restarts the clock there, and sends the newest request, printing nothing", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    clock("s1", {
      issue: "12",
      start: "2026-11-29T12:10:00.000Z",
      stage: "build",
    });
    const { f, sent } = app();
    const out = vi.spyOn(process.stdout, "write");
    const err = vi.spyOn(process.stderr, "write");

    expect(await main(deps({ fetch: f }))).toBe(0);

    expect(ofSession(sent, "s1", "session.work")).toEqual([
      expect.objectContaining({
        at: "2026-11-29T12:30:00.000Z",
        ticket: "12",
        stage: "build",
        data: { start: "2026-11-29T12:10:00.000Z" },
      }),
    ]);
    expect(ofSession(sent, "s1", "session.request")).toHaveLength(1);
    expect(readClock("s1")).toEqual(
      expect.objectContaining({
        issue: "12",
        start: "2026-11-29T12:30:00.000Z",
      }),
    );
    expect(out).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });

  it.each([
    ["the clock's start, with no note's start kept", {}],
    [
      "the start it already kept",
      {
        costFrom: "2026-11-29T12:10:00.000Z",
        start: "2026-11-29T12:20:00.000Z",
      },
    ],
  ])(
    "keeps where the next cost note measures from: %s",
    async (_what, held) => {
      transcript("s1", "2026-11-29T12:30:00.000Z");
      record("s1");
      clock("s1", { issue: "12", start: "2026-11-29T12:10:00.000Z", ...held });

      await main(deps());

      expect(readClock("s1")).toEqual({
        issue: "12",
        start: "2026-11-29T12:30:00.000Z",
        costFrom: "2026-11-29T12:10:00.000Z",
      });
    },
  );

  it("names the pull request the clock held on the window, and no ticket", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    clock("s1", {
      issue: "12",
      pr: 34,
      stage: "answer",
      start: "2026-11-29T12:10:00.000Z",
    });
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "s1", "session.work")).toEqual([
      expect.objectContaining({ pr: 34, ticket: null, stage: "answer" }),
    ]);
    expect(readClock("s1")).toEqual(expect.objectContaining({ pr: 34 }));
  });

  it.each([
    [
      "its pull request's repository",
      { pr: 34, prRepo: "acme/api" },
      "acme/api",
    ],
    [
      "the session's, for a pull request with no repository",
      { pr: 34 },
      "acme/app",
    ],
    ["the session's, with no pull request", { prRepo: "acme/api" }, "acme/app"],
  ])("sends the window under %s", async (_, held, repo) => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    clock("s1", { issue: "12", start: "2026-11-29T12:10:00.000Z", ...held });
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "s1", "session.work")).toEqual([
      expect.objectContaining({ repo }),
    ]);
  });

  it("sends a transcript's newest request though no entry follows it", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    writeFileSync(transcriptOf("s1"), JSON.stringify(reply("req_last")));
    record("s1");
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "s1", "session.request")).toHaveLength(1);
  });

  it("ends a skill still open at the session's last entry", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    writeFileSync(
      transcriptOf("s1"),
      [
        ...skillCall("toolu_s", "2026-11-29T12:02:00.000Z"),
        { type: "user", timestamp: "2026-11-29T12:30:00.000Z" },
      ]
        .map((l) => JSON.stringify(l))
        .join("\n"),
    );
    record("s1");
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "s1", "run.ended")).toEqual([
      expect.objectContaining({
        at: "2026-11-29T12:30:00.000Z",
        data: { run: "toolu_s", ended: "rule" },
      }),
    ]);
  });

  it("closes nothing, and sends nothing, while another closer holds the session's lock", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    const held = { issue: "12", start: "2026-11-29T12:10:00.000Z" };
    clock("s1", held);
    writeFileSync(join(recordsDir(env), "s1.lock"), "1");
    const { f, sent } = app();

    await main(deps({ send: { fetch: f, cwd: dir, waitMs: 0 } }));

    expect(sent.filter((e) => e.session === "s1")).toEqual([]);
    expect(readClock("s1")).toEqual(held);
  });

  it("closes no window with no clock, and still sends", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "s1", "session.work")).toEqual([]);
    expect(ofSession(sent, "s1", "session.request")).toHaveLength(1);
    expect(existsSync(clockOf("s1"))).toBe(false);
  });

  it("closes nothing, and leaves the clock, when it was already restarted after the session's last entry", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    clock("s1", { issue: "12", start: "2026-11-29T12:40:00.000Z" });
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "s1", "session.work")).toEqual([]);
    expect(readClock("s1").start).toBe("2026-11-29T12:40:00.000Z");
  });

  it("makes the record of a session it has none of, with now as first seen", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");

    await main(deps());

    expect(readRecord(env, "s1")).toEqual(
      expect.objectContaining({
        session: "s1",
        transcript: transcriptOf("s1"),
        repo: "acme/app",
        firstSeen: "2026-11-29T13:00:00.000Z",
      }),
    );
  });

  it("keeps an existing record's first seen when the session is resumed, with telemetry off too", async () => {
    vi.stubEnv("LUNAMILL_TELEMETRY", "0");
    record("s1", { firstSeen: "2026-11-29T09:00:00.000Z" });

    expect(
      await recordOf({ ...deps(), env: { ...env, LUNAMILL_TELEMETRY: "0" } }),
    ).toEqual(
      expect.objectContaining({
        record: expect.objectContaining({
          firstSeen: "2026-11-29T09:00:00.000Z",
        }),
      }),
    );
    expect(
      await recordOf({
        ...deps({ input: JSON.stringify({ session_id: "s2" }) }),
        env: { ...env, LUNAMILL_TELEMETRY: "0" },
      }),
    ).toEqual(
      expect.objectContaining({
        record: expect.objectContaining({
          firstSeen: "2026-11-29T13:00:00.000Z",
        }),
      }),
    );
    expect(readRecord(env, "s2")).not.toBeNull();
  });

  it("reads no transcript, and leaves the clock, with telemetry off", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    const held = { issue: "12", start: "2026-11-29T12:10:00.000Z" };
    clock("s1", held);
    const read = vi.fn((path: string) => readFileSync(path, "utf8"));
    const { f, sent } = app();

    await main({
      ...deps({ send: { fetch: f, cwd: dir, read } }),
      env: { ...env, LUNAMILL_TELEMETRY: "0" },
    });

    expect(read).not.toHaveBeenCalled();
    expect(readClock("s1")).toEqual(held);
    expect(sent).toEqual([]);
  });

  it.each([
    ["input that is not JSON", "not json"],
    ["input that names no session", "{}"],
  ])("exits 0, printing nothing, on %s", async (_, input) => {
    const out = vi.spyOn(process.stdout, "write");
    const err = vi.spyOn(process.stderr, "write");
    vi.stubEnv("CLAUDE_CODE_SESSION_ID", "");

    expect(await main(deps({ input }))).toBe(0);
    expect(out).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });

  it("exits 0, printing nothing, when the send fails", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    const out = vi.spyOn(process.stdout, "write");

    expect(await main(deps({ fetch: app(new Set(["s1"])).f }))).toBe(0);
    expect(out).not.toHaveBeenCalled();
  });
});

describe("the sweep before session-end's send", () => {
  it("ends every other session quiet for over an hour, and leaves one written to in the last hour", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    transcript("quiet", "2026-11-29T12:20:00.000Z", 2 * HOUR);
    record("quiet");
    clock("quiet", { issue: "7", start: "2026-11-29T12:00:00.000Z" });
    transcript("busy", "2026-11-29T12:55:00.000Z", 5 * 60_000);
    record("busy");
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "quiet", "session.work")).toEqual([
      expect.objectContaining({ ticket: "7", at: "2026-11-29T12:20:00.000Z" }),
    ]);
    expect(ofSession(sent, "quiet", "session.request")).toHaveLength(1);
    expect(sent.filter((e) => e.session === "busy")).toEqual([]);
  });

  it("sends a quiet session's window under the repository of the pull request its clock held", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    transcript("quiet", "2026-11-29T12:20:00.000Z", 2 * HOUR);
    record("quiet");
    clock("quiet", {
      issue: "7",
      pr: 58,
      prRepo: "acme/api",
      start: "2026-11-29T12:00:00.000Z",
    });
    const { f, sent } = app();

    await main(deps({ fetch: f }));

    expect(ofSession(sent, "quiet", "session.work")).toEqual([
      expect.objectContaining({ pr: 58, repo: "acme/api" }),
    ]);
  });

  it("leaves a session alone once the app has taken all of it, until its transcript is written again", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    transcript("quiet", "2026-11-29T11:00:00.000Z", 2 * HOUR);
    record("quiet");
    const read = vi.fn((path: string) => readFileSync(path, "utf8"));
    const first = app();
    await main(deps({ send: { fetch: first.f, cwd: dir, read } }));
    expect(ofSession(first.sent, "quiet", "session.request")).toHaveLength(1);
    read.mockClear();

    await main(deps({ send: { fetch: app().f, cwd: dir, read } }));
    expect(read.mock.calls.filter(([p]) => p.includes("quiet"))).toEqual([]);

    transcript("quiet", "2026-11-29T12:20:00.000Z", 2 * HOUR - 1000);
    await main(deps({ send: { fetch: app().f, cwd: dir, read } }));
    expect(read.mock.calls.filter(([p]) => p.includes("quiet"))).not.toEqual(
      [],
    );
  });

  it("removes the record of a session whose transcripts are gone or older than 30 days", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    record("gone");
    transcript("old", "2026-10-01T11:00:00.000Z", 31 * DAY);
    record("old");

    await main(deps());

    expect(readRecord(env, "gone")).toBeNull();
    expect(readRecord(env, "old")).toBeNull();
    expect(readRecord(env, "s1")).not.toBeNull();
  });

  it("goes on to the next session when one fails, and still makes its own send", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    transcript("broken", "2026-11-29T11:00:00.000Z", 2 * HOUR);
    record("broken");
    transcript("quiet", "2026-11-29T11:00:00.000Z", 2 * HOUR);
    record("quiet");
    const { f, sent } = app();
    const read = (path: string) => {
      if (path.includes("broken")) throw new Error("EACCES");
      return readFileSync(path, "utf8");
    };

    expect(await main(deps({ send: { fetch: f, cwd: dir, read } }))).toBe(0);
    expect(sent.filter((e) => e.session === "broken")).toEqual([]);

    expect(ofSession(sent, "quiet", "session.request")).toHaveLength(1);
    expect(ofSession(sent, "s1", "session.request")).toHaveLength(1);
  });
});

describe("what a session sends from", () => {
  const at = (m: number) =>
    `2026-11-29T12:${String(m).padStart(2, "0")}:00.000Z`;
  const reads = () => vi.fn((path: string) => readFileSync(path, "utf8"));
  const sessionsRead = (read: ReturnType<typeof reads>) =>
    new Set(read.mock.calls.map(([path]) => path));

  /** This machine with no key, before anyone signed in. */
  const noKey = () => ({ ...env, LUNAMILL_TELEMETRY_TOKEN: undefined });
  const paused = (e: Deps["env"]) => ({ ...e, DO_NOT_TRACK: "1" });
  /** Keeps a key in the credentials file, as `lunamill login` does. */
  function signIn(moment?: string) {
    writeCredential({
      tool: "telemetry",
      site: "api.test",
      values: {
        LUNAMILL_TELEMETRY_TOKEN: "lmk_file",
        ...(moment ? { "signed-in": moment } : {}),
      },
      env,
    });
    return noKey();
  }

  const hook = (session: string, e: Deps["env"], minute: number) => ({
    ...deps({
      input: JSON.stringify({
        session_id: session,
        transcript_path: transcriptOf(session),
      }),
      now: () => new Date(at(minute)),
    }),
    env: e,
  });
  /** `lunamill session-start`'s part in the record. */
  const start = (session: string, e: Deps["env"], minute: number) =>
    recordOf(hook(session, e, minute));
  const end = (
    session: string,
    e: Deps["env"],
    o: { fetch?: typeof fetch; read?: (path: string) => string } = {},
  ) =>
    main({
      ...hook(session, e, 50),
      send: { fetch: o.fetch ?? app().f, cwd: dir, read: o.read },
    });

  /** A transcript with a request at each of these minutes, and an entry
   * after the last. */
  function requests(session: string, minutes: number[], ago = 0) {
    transcript(session, at(0), ago);
    const { mtime } = statSync(transcriptOf(session));
    writeFileSync(
      transcriptOf(session),
      [
        ...minutes.map((m) => reply(`req_${session}_${m}`, at(m))),
        { type: "user", timestamp: at(Math.max(...minutes) + 1) },
      ]
        .map((l) => JSON.stringify(l))
        .join("\n"),
    );
    utimesSync(transcriptOf(session), mtime, mtime);
  }
  const requestsSent = (sent: TelemetryEvent[], session: string) =>
    ofSession(sent, session, "session.request").map((e) => e.at);

  it("leaves alone, unread, a session that ended before the machine signed in", async () => {
    requests("before", [1], 2 * HOUR);
    await start("before", noKey(), 0);
    await end("before", noKey());
    const signedIn = signIn(new Date(Date.now() - HOUR).toISOString());
    requests("s1", [1]);
    const { f, sent } = app();
    const read = reads();

    await end("s1", signedIn, { fetch: f, read });

    expect(ofSession(sent, "before", "session.request")).toEqual([]);
    expect(sessionsRead(read)).toEqual(new Set([transcriptOf("s1")]));
  });

  it("leaves alone, unread, a session that ran paused, once the pause is over", async () => {
    const signedIn = signIn(at(0));
    requests("quiet", [1], 2 * HOUR);
    await start("quiet", paused(signedIn), 0);
    await end("quiet", paused(signedIn));
    requests("s1", [1]);
    const { f, sent } = app();
    const read = reads();

    await end("s1", signedIn, { fetch: f, read });

    expect(ofSession(sent, "quiet", "session.request")).toEqual([]);
    expect(sessionsRead(read)).toEqual(new Set([transcriptOf("s1")]));
  });

  it("sends what a session running at the sign-in did after it, through a command's send", async () => {
    requests("s1", [1, 20]);
    await start("s1", noKey(), 0);
    const signedIn = signIn(at(10));
    const { f, sent } = app();
    vi.stubGlobal("fetch", f);

    await machineSessions(signedIn).send("s1", "acme/app", [
      { start: at(0), end: at(30), ticket: "12", pr: null, stage: "refine" },
    ]);

    expect(requestsSent(sent, "s1")).toEqual([at(20)]);
    expect(ofSession(sent, "s1", "session.work")).toEqual([
      expect.objectContaining({ at: at(30), data: { start: at(10) } }),
    ]);
  });

  it("sends what a paused session did once it was resumed without the pause", async () => {
    const signedIn = signIn("2026-11-29T11:00:00.000Z");
    requests("s1", [1, 20]);
    await start("s1", paused(signedIn), 0);
    await start("s1", signedIn, 10);
    const { f, sent } = app();

    await end("s1", signedIn, { fetch: f });

    expect(requestsSent(sent, "s1")).toEqual([at(20)]);
  });

  it("sends from the sign-in a session that came out of a pause with no key", async () => {
    requests("s1", [1, 12, 20]);
    await start("s1", paused(noKey()), 0);
    await start("s1", noKey(), 10);
    const signedIn = signIn(at(15));
    const { f, sent } = app();

    await end("s1", signedIn, { fetch: f });

    expect(requestsSent(sent, "s1")).toEqual([at(20)]);
  });

  it("sends, with the variable's key, a session from when it first ran with it, and reads none that never did", async () => {
    requests("never", [1], 2 * HOUR);
    await start("never", noKey(), 0);
    requests("joined", [1, 20], 2 * HOUR);
    await start("joined", noKey(), 0);
    await start("joined", env, 10);
    requests("s1", [1]);
    const { f, sent } = app();
    const read = reads();

    await end("s1", env, { fetch: f, read });

    expect(requestsSent(sent, "joined")).toEqual([at(20)]);
    expect(sessionsRead(read)).toEqual(
      new Set([transcriptOf("joined"), transcriptOf("s1")]),
    );
  });

  it("sends a session only from when it last got the variable's key back", async () => {
    requests("s1", [1, 12, 25]);
    await start("s1", env, 0);
    await start("s1", noKey(), 10);
    await start("s1", env, 20);
    const { f, sent } = app();

    await end("s1", env, { fetch: f });

    expect(requestsSent(sent, "s1")).toEqual([at(25)]);
  });

  it("sends, on a machine whose key has no sign-in moment, a session from when it first runs there", async () => {
    const signedIn = signIn();
    requests("old", [1], 2 * HOUR);
    record("old", { keyedFrom: undefined });
    requests("s1", [1, 20]);
    record("s1", { keyedFrom: undefined });
    await start("s1", signedIn, 10);
    const { f, sent } = app();
    const read = reads();

    await end("s1", signedIn, { fetch: f, read });

    expect(requestsSent(sent, "s1")).toEqual([at(20)]);
    expect(sessionsRead(read)).toEqual(new Set([transcriptOf("s1")]));
  });

  it("sends what an earlier send missed while the machine stays signed in", async () => {
    const signedIn = signIn("2026-11-29T11:00:00.000Z");
    requests("missed", [1], 2 * HOUR);
    await start("missed", signedIn, 0);
    await end("missed", signedIn, { fetch: app(new Set(["missed"])).f });
    // The queue lost what that send left in it, and its wait is over.
    rmSync(join(dir, "spool", "events"), { recursive: true });
    rmSync(join(dir, "spool", "state.json"));
    requests("s1", [1]);
    const { f, sent } = app();

    await end("s1", signedIn, { fetch: f });

    expect(requestsSent(sent, "missed")).toEqual([at(1)]);
  });

  it.each([
    ["marked paused", { paused: true as const }],
    ["marked off", { off: true as const }],
    ["with no keyedFrom", { keyedFrom: undefined }],
    [
      "last written before the moment it sends from",
      { sendsFrom: new Date().toISOString() },
    ],
  ])(
    "removes the record of a session %s once its transcripts are older than 30 days",
    async (_, over) => {
      requests("kept", [1], 29 * DAY);
      record("kept", over);
      requests("old", [1], 31 * DAY);
      record("old", over);
      requests("s1", [1]);

      await end("s1", env);

      expect(readRecord(env, "kept")).not.toBeNull();
      expect(readRecord(env, "old")).toBeNull();
    },
  );

  it.each([
    ["a send", (s: Sessions) => s.send("s1", "acme/app", [])],
    [
      "the start of its clock",
      async (s: Sessions) => void s.firstSeen("s1", "acme/app"),
    ],
  ])(
    "marks a session paused, with a key or none, at %s of a paused command",
    async (_, touch) => {
      requests("s1", [1]);
      const { f, sent } = app();
      vi.stubGlobal("fetch", f);
      for (const e of [env, noKey()]) {
        const before = record("s1");
        await touch(machineSessions(paused(e)));
        expect(readRecord(env, "s1")).toEqual({ ...before, paused: true });
      }
      expect(sent).toEqual([]);
    },
  );

  describe("by the config of the session's repository", () => {
    const ON = "telemetry: true\n";
    const OFF = "telemetry: false\n";
    const STAGES = "telemetry:\n  detail: stages\n";
    const a = (telemetry: string) => repositoryAt(join(dir, "a"), telemetry);
    const b = (telemetry: string) => repositoryAt(join(dir, "b"), telemetry);

    /** Runs a command's part in a checkout, at this minute. */
    async function within(cwd: string, minute: number, fn: () => unknown) {
      const here = process.cwd();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(at(minute)));
      process.chdir(cwd);
      try {
        await fn();
      } finally {
        process.chdir(here);
        vi.useRealTimers();
      }
    }
    /** What a command that closes a window sends for its session. */
    const send = (e: Deps["env"] = env, windows: Window[] = []) =>
      machineSessions(e).send("s1", "acme/app", windows);
    const claimed = {
      type: "ticket.status",
      data: { to: "claimed" },
    } as const;
    const window = (over: Partial<Window> = {}): Window => ({
      start: at(0),
      end: at(30),
      ticket: "12",
      pr: null,
      stage: "build",
      ...over,
    });

    /** A transcript with a skill's run at each of these minutes, and an
     * agent's own with a request a minute after each. */
    function runs(session: string, minutes: number[], ago = 0) {
      transcript(session, at(0), ago);
      const { mtime } = statSync(transcriptOf(session));
      const subagents = join(dir, "claude/projects/p", session, "subagents");
      mkdirSync(subagents, { recursive: true });
      const last = {
        type: "user",
        timestamp: at(Math.max(...minutes) + 2),
      };
      for (const [path, lines] of [
        [
          transcriptOf(session),
          minutes.flatMap((m) => skillCall(`toolu_${m}`, at(m))),
        ],
        [
          join(subagents, "agent-x.jsonl"),
          minutes.map((m) => reply(`req_${session}_${m}`, at(m + 1))),
        ],
      ] as const) {
        writeFileSync(
          path,
          [...lines, last].map((l) => JSON.stringify(l)).join("\n"),
        );
        utimesSync(path, mtime, mtime);
      }
    }
    const started = (sent: TelemetryEvent[], session: string) =>
      ofSession(sent, session, "run.started").map((e) => e.at);
    const named = (sent: TelemetryEvent[], session: string) =>
      ofSession(sent, session, "session.request")
        .filter((e) => (e.data as { agent: string | null }).agent !== null)
        .map((e) => e.at);

    it("sweeps no session of a repository that is off, from a command in another, and marks each", async () => {
      const off = b(OFF);
      for (const session of ["b1", "b2", "b3"]) {
        requests(session, [1], 2 * HOUR);
        record(session, { root: off, repo: "acme/api" });
      }
      requests("s1", [1]);
      record("s1", { root: a(ON) });
      const { f, sent } = app();
      const read = reads();
      vi.mocked(repositorySays).mockClear();

      await end("s1", env, { fetch: f, read });

      expect(sessionsRead(read)).toEqual(new Set([transcriptOf("s1")]));
      expect(new Set(sent.map((e) => e.session))).toEqual(new Set(["s1"]));
      for (const session of ["b1", "b2", "b3"])
        expect(readRecord(env, session)).toMatchObject({ off: true });
      expect(
        vi.mocked(repositorySays).mock.calls.filter(([, at]) => at === off),
      ).toHaveLength(1);
    });

    it("neither reads nor sends its own session where telemetry is off, and still sweeps another repository's", async () => {
      requests("s1", [1]);
      record("s1", { root: a(OFF) });
      requests("quiet", [1], 2 * HOUR);
      record("quiet", { root: b(ON) });
      const { f, sent } = app();
      const read = reads();

      await end("s1", env, { fetch: f, read });

      expect(sessionsRead(read)).toEqual(new Set([transcriptOf("quiet")]));
      expect(new Set(sent.map((e) => e.session))).toEqual(new Set(["quiet"]));
      expect(readRecord(env, "s1")).toMatchObject({ off: true });
    });

    it.each([
      [
        "lunamill session-end",
        async (f: typeof fetch) => {
          clock("s1", { issue: "12", start: at(0) });
          await start("s1", env, 10);
          await end("s1", env, { fetch: f });
        },
        at(21),
      ],
      [
        "a command's send",
        async (f: typeof fetch) => {
          vi.stubGlobal("fetch", f);
          await within(join(dir, "a"), 10, () => send(env, [window()]));
        },
        at(30),
      ],
    ])(
      "sends, by %s, only what a session did since its repository was found on again",
      async (_, command, last) => {
        requests("s1", [1, 20]);
        const before = record("s1", { root: a(OFF) });
        await start("s1", env, 0);
        setTelemetry(join(dir, "a"), ON);
        const { f, sent } = app();

        await command(f);

        expect(requestsSent(sent, "s1")).toEqual([at(20)]);
        expect(ofSession(sent, "s1", "session.work")).toEqual([
          expect.objectContaining({ at: last, data: { start: at(10) } }),
        ]);
        const after = readRecord(env, "s1")!;
        expect(after).toMatchObject({
          firstSeen: before.firstSeen,
          sendsFrom: at(10),
        });
        expect(after.off).toBeUndefined();
      },
    );

    it("leaves a marked session alone in a sweep once its repository is on again, reading neither its config nor its transcript", async () => {
      requests("quiet", [1], 2 * HOUR);
      const marked = record("quiet", { root: b(ON), off: true });
      requests("s1", [1]);
      record("s1", { root: a(ON) });
      const read = reads();
      vi.mocked(repositorySays).mockClear();

      await end("s1", env, { read });

      expect(sessionsRead(read)).toEqual(new Set([transcriptOf("s1")]));
      expect(
        vi
          .mocked(repositorySays)
          .mock.calls.filter(([, at]) => at === marked.root),
      ).toEqual([]);
      expect(readRecord(env, "quiet")).toEqual(marked);
    });

    it("marks and unmarks a session on a machine with no key, changing nothing else", async () => {
      requests("s1", [1]);
      const before = record("s1", { root: a(OFF), keyedFrom: undefined });

      await start("s1", noKey(), 10);
      expect(readRecord(env, "s1")).toEqual({ ...before, off: true });

      setTelemetry(join(dir, "a"), ON);
      await start("s1", noKey(), 20);
      expect(readRecord(env, "s1")).toEqual({ ...before, sendsFrom: at(20) });
    });

    it("passes over a session whose config can't be read, and sends it whole once it can", async () => {
      requests("s1", [1, 20]);
      requests("quiet", [2], 2 * HOUR);
      const root = a(ON);
      const own = record("s1", { root });
      const quiet = record("quiet", { root });
      loseLock(root);
      const held = { issue: "12", start: at(0) };
      clock("s1", held);
      const passed = app();
      const read = reads();

      await end("s1", env, { fetch: passed.f, read });

      expect(read).not.toHaveBeenCalled();
      expect(passed.sent).toEqual([]);
      expect(readRecord(env, "s1")).toEqual(own);
      expect(readRecord(env, "quiet")).toEqual(quiet);
      expect(readClock("s1")).toEqual(held);

      setTelemetry(root, ON);
      const { f, sent } = app();
      await end("s1", env, { fetch: f });

      expect(requestsSent(sent, "s1")).toEqual([at(1), at(20)]);
      expect(requestsSent(sent, "quiet")).toEqual([at(2)]);
    });

    it("passes over the session of a command whose config can't be read, and marks nothing", async () => {
      // A transcript that can't be read is noted as not recorded.
      mkdirSync(transcriptOf("s1"), { recursive: true });
      const root = a(ON);
      record("s1", { root });
      loseLock(root);
      const { f, sent } = app();
      vi.stubGlobal("fetch", f);

      await within(root, 30, () => send(env, [window()]));
      expect(sent).toEqual([]);
      expect(new Spool(join(dir, "spool")).state().notRecorded).toBeNull();
      expect(readRecord(env, "s1")).not.toHaveProperty("off");

      rmSync(transcriptOf("s1"), { recursive: true });
      requests("s1", [1]);
      setTelemetry(root, ON);
      await within(root, 40, () => send());
      expect(requestsSent(sent, "s1")).toEqual([at(1)]);
    });

    it("names no skill of a session found with detail: stages, from a later sweep too", async () => {
      runs("s1", [1]);
      runs("quiet", [2], 2 * HOUR);
      const root = a(STAGES);
      record("s1", { root });
      record("quiet", { root });
      const { f, sent } = app();

      await start("quiet", env, 0);
      setTelemetry(root, ON);
      await end("s1", env, { fetch: f });

      expect(started(sent, "s1")).toContain(at(1));
      expect(named(sent, "s1")).toEqual([at(2)]);
      expect(requestsSent(sent, "quiet")).toEqual([at(2), at(3)]);
      expect(started(sent, "quiet")).toEqual([]);
      expect(named(sent, "quiet")).toEqual([]);
      expect(readRecord(env, "quiet")).toMatchObject({ stages: true });
    });

    it("names only what started since a session was found with detail: skills again", async () => {
      runs("s1", [1, 20]);
      const root = a(STAGES);
      record("s1", { root });
      await start("s1", env, 0);
      setTelemetry(root, ON);
      await start("s1", env, 10);
      const { f, sent } = app();

      await end("s1", env, { fetch: f });

      expect(requestsSent(sent, "s1").sort()).toEqual([
        at(1),
        at(2),
        at(20),
        at(21),
      ]);
      expect(started(sent, "s1")).toEqual([at(20)]);
      expect(named(sent, "s1")).toEqual([at(21)]);
    });

    it("counts a session with detail: stages as sent, so the next sweep reads none of it", async () => {
      runs("quiet", [1], 2 * HOUR);
      const root = a(STAGES);
      record("quiet", { root });
      requests("s1", [1]);
      record("s1", { root });
      await end("s1", env);
      expect(readRecord(env, "quiet")).toHaveProperty("sweptAt");
      const read = reads();

      await end("s1", env, { read });

      expect(sessionsRead(read)).toEqual(new Set([transcriptOf("s1")]));
    });

    it("sends a session whose checkout is gone", async () => {
      requests("quiet", [1], 2 * HOUR);
      record("quiet", { root: join(dir, "gone") });
      requests("s1", [1]);
      record("s1");
      const { f, sent } = app();

      await end("s1", env, { fetch: f });

      expect(requestsSent(sent, "quiet")).toEqual([at(1)]);
    });

    it("sends a session by its own repository's config, from a command in one that is off", async () => {
      runs("s1", [1, 3]);
      const root = a(ON);
      record("s1", { root });
      const { f, sent } = app();
      vi.stubGlobal("fetch", f);

      await within(b(OFF), 30, async () => {
        await recordEvent(claimed, env);
        await send(env, [window({ quiet: true })]);
      });

      expect(new Set(sent.map((e) => e.type))).toEqual(
        new Set([
          "session.request",
          "session.working",
          "run.started",
          "run.ended",
        ]),
      );
      expect(new Set(sent.map((e) => e.repo))).toEqual(new Set(["acme/app"]));
      expect(readRecord(env, "s1")).not.toHaveProperty("off");
    });

    it.each([
      ["", () => ({})],
      [
        ", whatever LUNAMILL_LOCK names",
        () => ({ LUNAMILL_LOCK: join(dir, "b/.lunamill/config.lock") }),
      ],
      [
        ", whatever LUNAMILL_CONFIG names",
        () => ({ LUNAMILL_CONFIG: join(dir, "b/.lunamill/config.yaml") }),
      ],
    ])(
      "sends nothing of a session whose repository is off, from a command in one that is on%s",
      async (_, over) => {
        const on = b(ON);
        const e = { ...env, ...over() };
        // A transcript that can't be read is noted as not recorded.
        mkdirSync(transcriptOf("s1"), { recursive: true });
        record("s1", { root: a(OFF) });
        const { f, sent } = app();
        vi.stubGlobal("fetch", f);

        await within(on, 30, async () => {
          await recordEvent(claimed, e);
          await send(e, [window()]);
        });

        expect(sent.map((s) => s.type)).toEqual(["ticket.status"]);
        expect(readRecord(env, "s1")).toMatchObject({ off: true });
        expect(new Spool(join(dir, "spool")).state().notRecorded).toBeNull();
      },
    );

    it("goes by the lock LUNAMILL_LOCK names, from a command in its own checkout", async () => {
      const root = a(ON);
      requests("s1", [1]);
      record("s1", { root });

      await within(root, 30, () =>
        send({ ...env, LUNAMILL_LOCK: join(b(OFF), ".lunamill/config.lock") }),
      );

      expect(readRecord(env, "s1")).toMatchObject({ off: true });
    });

    it("sweeps another repository's session from a command in one that is off", async () => {
      requests("s1", [1]);
      record("s1", { root: a(OFF) });
      requests("quiet", [1]);
      utimesSync(
        transcriptOf("quiet"),
        new Date("2026-11-29T10:00:00.000Z"),
        new Date("2026-11-29T10:00:00.000Z"),
      );
      const seen = "2026-11-29T09:00:00.000Z";
      record("quiet", { root: b(ON), firstSeen: seen, keyedFrom: seen });
      const { f, sent } = app();
      vi.stubGlobal("fetch", f);

      await within(join(dir, "a"), 30, () => send());

      expect(new Set(sent.map((e) => e.session))).toEqual(new Set(["quiet"]));
    });

    it("is found by a command's send on a machine with no key, and not by the start of its clock", async () => {
      requests("s1", [1]);
      const root = a(OFF);
      record("s1", { root });

      await within(root, 30, () =>
        machineSessions(noKey()).firstSeen("s1", "acme/app"),
      );
      expect(readRecord(env, "s1")).not.toHaveProperty("off");

      await within(root, 30, () => send(noKey()));
      expect(readRecord(env, "s1")).toMatchObject({ off: true });
    });

    it.each([
      ["is on", () => a(ON), false],
      ["is off", () => a(OFF), true],
      [
        "can't be read",
        () => {
          loseLock(a(ON));
          return join(dir, "a");
        },
        true,
      ],
    ])(
      "keeps back the windows of a checkout whose telemetry %s: %s",
      async (_, root, quiet) => {
        await within(root(), 30, async () =>
          expect(await machineSessions(env).quietHere()).toBe(quiet),
        );
      },
    );

    it("goes by the config of the worktree its hook runs in", async () => {
      const root = a(ON);
      const tree = worktreeOf(root, join(dir, "tree"));
      setTelemetry(tree, OFF);
      record("s1", { root });

      await recordOf({ ...hook("s1", env, 10), cwd: tree });

      expect(readRecord(env, "s1")).toMatchObject({ off: true });
    });

    it("goes by the config of the worktree its command runs in", async () => {
      const root = a(ON);
      const tree = worktreeOf(root, join(dir, "tree"));
      setTelemetry(tree, OFF);
      requests("s1", [1]);
      record("s1", { root });
      const { f, sent } = app();
      vi.stubGlobal("fetch", f);

      await within(tree, 30, () => send());

      expect(sent).toEqual([]);
      expect(readRecord(env, "s1")).toMatchObject({ off: true });
    });

    it.each([
      [
        "a session's end",
        "s1",
        async (f: typeof fetch) => end("s1", env, { fetch: f }),
      ],
      [
        "another session's sweep",
        "quiet",
        async (f: typeof fetch) => {
          requests("s1", [1]);
          record("s1");
          await end("s1", env, { fetch: f });
        },
      ],
    ])(
      "sends no window of a pull request whose repository was off as the clock took it, by %s",
      async (_, session, command) => {
        const root = a(ON);
        const held = { issue: "12", pr: 58, prRepo: "acme/api", start: at(0) };
        const closing = async (over: object) => {
          requests(session, [1, 20], session === "quiet" ? 2 * HOUR : 0);
          record(session, { root });
          clock(session, { ...held, ...over });
          const { f, sent } = app();
          await command(f);
          expect(readClock(session)).toMatchObject({ start: at(21) });
          return ofSession(sent, session, "session.work");
        };

        expect(await closing({})).toHaveLength(1);
        expect(await closing({ prQuiet: true })).toEqual([]);
        expect(readRecord(env, session)).toHaveProperty("sweptAt");
      },
    );
  });
});

describe("the sweep after runs are read differently", () => {
  /** A quiet session with a skill still open, whose run ends at its last
   * entry, written two hours ago. */
  function quietWithRun() {
    transcript("quiet", "2026-11-29T12:30:00.000Z", 2 * HOUR);
    writeFileSync(
      transcriptOf("quiet"),
      [
        ...skillCall("toolu_q", "2026-11-29T12:02:00.000Z"),
        { type: "user", timestamp: "2026-11-29T12:25:00.000Z" },
      ]
        .map((l) => JSON.stringify(l))
        .join("\n"),
    );
    const t = (Date.now() - 2 * HOUR) / 1000;
    utimesSync(transcriptOf("quiet"), t, t);
    record("quiet");
  }

  /** Sweeps once with `reading`, then forgets that the app took the run's
   * end, as if that reading had sent it at another time. Returns its id. */
  async function sweptWithout(reading: string): Promise<string> {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    quietWithRun();
    const first = app();
    await main(deps({ send: { fetch: first.f, cwd: dir, reading } }));
    const [ended] = ofSession(first.sent, "quiet", "run.ended");
    const kept = readRecord(env, "quiet")!;
    writeRecord(env, {
      ...kept,
      taken: kept.taken.filter((id) => id !== ended!.id),
    });
    return ended!.id!;
  }

  it("does session-end again for a quiet session another reading swept, sending only the end it moved, and keeps both readings", async () => {
    const id = await sweptWithout("old");
    const { f, sent } = app();

    await main(deps({ send: { fetch: f, cwd: dir, reading: "new" } }));

    expect(sent.filter((e) => e.session === "quiet")).toEqual([
      expect.objectContaining({ id, type: "run.ended" }),
    ]);
    expect(readRecord(env, "quiet")!.sweptWith).toEqual(["old", "new"]);
  });

  it("leaves a quiet session alone when its record keeps this reading", async () => {
    await sweptWithout("old");
    const { f, sent } = app();

    await main(deps({ send: { fetch: f, cwd: dir, reading: "old" } }));

    expect(sent.filter((e) => e.session === "quiet")).toEqual([]);
  });

  it("leaves it for session-end's sweep when a command sweeps before its own send", async () => {
    await sweptWithout("another Lunamill");
    const { f, sent } = app();
    vi.stubGlobal("fetch", f);

    await machineSessions(env).send("s1", "acme/app", []);

    expect(sent.filter((e) => e.session === "quiet")).toEqual([]);
  });

  it("reads a record swept before readings were kept again", async () => {
    const id = await sweptWithout("old");
    const { sweptWith: _, ...kept } = readRecord(env, "quiet")!;
    writeRecord(env, kept);
    const { f, sent } = app();

    await main(deps({ send: { fetch: f, cwd: dir, reading: "old" } }));

    expect(sent.filter((e) => e.session === "quiet")).toEqual([
      expect.objectContaining({ id, type: "run.ended" }),
    ]);
  });

  it("sweeps a session written since it was swept as before, and keeps this reading alone", async () => {
    await sweptWithout("old");
    const t = (Date.now() - 2 * HOUR + 1000) / 1000;
    utimesSync(transcriptOf("quiet"), t, t);

    await main(deps({ send: { fetch: app().f, cwd: dir, reading: "new" } }));

    expect(readRecord(env, "quiet")!.sweptWith).toEqual(["new"]);
  });
});

describe("the readings a record keeps", () => {
  const stored = (sweptWith: unknown) => {
    mkdirSync(recordsDir(env), { recursive: true });
    writeFileSync(
      join(recordsDir(env), "raw.json"),
      JSON.stringify({
        session: "raw",
        firstSeen: "2026-11-29T12:00:00.000Z",
        taken: [],
        sweptWith,
      }),
    );
    return readRecord(env, "raw")!.sweptWith;
  };

  it("reads anything but a list as none", () => {
    expect(stored("0.1.31")).toBeUndefined();
  });

  it("keeps only the readings in a list", () => {
    expect(stored(["0.1.31", 3, null])).toEqual(["0.1.31"]);
  });
});

describe("the reading of runs", () => {
  const read = () => "export const runs = 1;";

  it("is the version when run as a single file", () => {
    expect(readingOf({ singleFile: true, version: () => "0.1.31", read })).toBe(
      "0.1.31",
    );
  });

  it("is a hash of the module's content from a checkout, which changes with it", () => {
    const one = readingOf({ singleFile: false, version: () => "0", read });
    const two = readingOf({
      singleFile: false,
      version: () => "0",
      read: () => "export const runs = 2;",
    });
    expect(one).toMatch(/^[0-9a-f]{16}$/);
    expect(two).toMatch(/^[0-9a-f]{16}$/);
    expect(one).not.toBe(two);
  });

  it("is, from this checkout, the hash of src/lib/runs.mts", () => {
    expect(runsReading()).toBe(
      createHash("sha256")
        .update(readFileSync("src/lib/runs.mts", "utf8"))
        .digest("hex")
        .slice(0, 16),
    );
  });

  it("is the version when the module cannot be read", () => {
    expect(
      readingOf({
        singleFile: false,
        version: () => "0.0.0-development",
        read: () => {
          throw new Error("ENOENT");
        },
      }),
    ).toBe("0.0.0-development");
  });
});

describe("a command's send, on the machine's own sessions", () => {
  const sending = () => {
    const { f, sent } = app();
    vi.stubGlobal("fetch", f);
    return sent;
  };

  it("leaves out a transcript's newest request while no entry follows it", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    writeFileSync(
      transcriptOf("s1"),
      [
        reply("req_1"),
        { type: "user", timestamp: "2026-11-29T12:02:00.000Z" },
        reply("req_2", "2026-11-29T12:03:00.000Z"),
      ]
        .map((l) => JSON.stringify(l))
        .join("\n"),
    );
    record("s1");
    const sent = sending();

    await machineSessions(env).send("s1", "acme/app", []);

    expect(ofSession(sent, "s1", "session.request")).toHaveLength(1);
  });

  it("first sweeps the machine's other sessions that have gone quiet", async () => {
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    transcript("quiet", "2026-11-29T12:20:00.000Z", 2 * HOUR);
    record("quiet");
    const sent = sending();

    await machineSessions(env).send("s1", "acme/app", []);

    expect(ofSession(sent, "quiet", "session.request")).toHaveLength(1);
  });

  it("closes the window of a quiet session whose record was made in another folder", async () => {
    const repo = join(dir, "repo");
    mkdirSync(repo);
    execFileSync("git", ["init", "-q"], { cwd: repo });
    transcript("quiet", "2026-11-29T12:20:00.000Z", 2 * HOUR);
    const here = process.cwd();
    process.chdir(repo);
    try {
      writeRecord(env, {
        ...freshRecord("quiet", {
          env,
          repo: "acme/app",
          now: "2026-11-29T12:00:00.000Z",
        }),
        keyedFrom: "2026-11-29T12:00:00.000Z",
      });
    } finally {
      process.chdir(here);
    }
    writeFileSync(
      join(repo, ".git", "work-clock-quiet"),
      JSON.stringify({ issue: "7", start: "2026-11-29T12:00:00.000Z" }),
    );
    transcript("s1", "2026-11-29T12:30:00.000Z");
    record("s1");
    const sent = sending();

    await machineSessions(env).send("s1", "acme/app", []);

    expect(ofSession(sent, "quiet", "session.work")).toEqual([
      expect.objectContaining({ ticket: "7", at: "2026-11-29T12:20:00.000Z" }),
    ]);
  });

  it("finds the skill that started a stage in the session's transcript, with telemetry off too", () => {
    vi.stubEnv("LUNAMILL_TELEMETRY", "off");
    mkdirSync(join(dir, "claude", "projects", "p"), { recursive: true });
    writeFileSync(
      transcriptOf("s1"),
      skillCall("toolu_d", "2026-11-29T12:20:00.000Z")
        .map((l) => JSON.stringify(l))
        .join("\n"),
    );

    expect(machineSessions(env).opener("s1", "2026-11-29T12:00:00.000Z")).toBe(
      "2026-11-29T12:20:00.000Z",
    );
  });

  it.each([
    ["is missing", () => {}],
    [
      "cannot be read",
      () => mkdirSync(transcriptOf("s1"), { recursive: true }),
    ],
  ])("finds none when the session's transcript %s", (_, make) => {
    make();
    expect(
      machineSessions(env).opener("s1", "2026-11-29T12:00:00.000Z"),
    ).toBeNull();
  });

  it("makes the record of a session it has none of, with the command's time as first seen, and keeps it", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-29T14:00:00.000Z"));
    const sessions = machineSessions(env);

    expect(sessions.firstSeen("new", "acme/app")).toBe(
      "2026-11-29T14:00:00.000Z",
    );
    vi.setSystemTime(new Date("2026-11-29T15:00:00.000Z"));
    expect(sessions.firstSeen("new", "acme/app")).toBe(
      "2026-11-29T14:00:00.000Z",
    );
    expect(readRecord(env, "new")).toEqual(
      expect.objectContaining({
        repo: "acme/app",
        firstSeen: "2026-11-29T14:00:00.000Z",
      }),
    );
  });
});
