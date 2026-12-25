import { existsSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeCredential } from "../src/lib/credentials.mts";
import {
  ensureRecord,
  found,
  readRecord,
  recordsDir,
  sendingFrom,
  touch,
  withLock,
  writeRecord,
  type SessionRecord,
} from "../src/telemetry/sessions.mts";

let dir: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "sessions-"));
  env = { LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool") };
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const lockOf = (session: string) => join(recordsDir(env), `${session}.lock`);

describe("a session's lock", () => {
  it("makes a second closer wait until the first lets go", async () => {
    const order: string[] = [];
    let release = () => {};
    const first = withLock(env, "s1", async () => {
      order.push("first in");
      await new Promise<void>((r) => (release = r));
      order.push("first out");
    });
    const second = withLock(env, "s1", () => order.push("second in"), {
      waitMs: 5000,
    });
    release();
    await Promise.all([first, second]);

    expect(order).toEqual(["first in", "first out", "second in"]);
    expect(existsSync(lockOf("s1"))).toBe(false);
  });

  it("returns null, and runs nothing, when the lock is not let go in time", async () => {
    let ran = false;
    let release = () => {};
    const first = withLock(
      env,
      "s1",
      () => new Promise<void>((r) => (release = r)),
    );

    expect(await withLock(env, "s1", () => (ran = true))).toBeNull();
    expect(ran).toBe(false);
    expect(existsSync(lockOf("s1"))).toBe(true);

    release();
    await first;
  });

  it("holds one session's lock without holding another's", async () => {
    let release = () => {};
    const first = withLock(
      env,
      "s1",
      () => new Promise<void>((r) => (release = r)),
    );

    expect(await withLock(env, "s2", () => "ran")).toBe("ran");

    release();
    await first;
  });

  it("takes over a lock a closer left over 10 minutes ago, and leaves a newer one", async () => {
    let release = () => {};
    const dead = withLock(
      env,
      "s1",
      () => new Promise<void>((r) => (release = r)),
    );
    const age = (minutes: number) => {
      const t = (Date.now() - minutes * 60_000) / 1000;
      utimesSync(lockOf("s1"), t, t);
    };

    age(9);
    expect(await withLock(env, "s1", () => "ran")).toBeNull();
    age(11);
    expect(await withLock(env, "s1", () => "ran")).toBe("ran");

    release();
    await dead;
  });
});

describe("the moment a session sends from", () => {
  const FIRST = "2026-12-24T10:00:00.000Z";
  const SIGN_IN = "2026-12-24T11:00:00.000Z";
  const KEYED = "2026-12-24T12:00:00.000Z";
  const RESUMED = "2026-12-24T13:00:00.000Z";
  const NOW = "2026-12-24T14:00:00.000Z";

  const record = (over: Partial<SessionRecord> = {}): SessionRecord => ({
    session: "s1",
    transcript: null,
    root: dir,
    repo: "acme/app",
    clock: join(dir, "clock"),
    firstSeen: FIRST,
    taken: [],
    ...over,
  });
  /** The environment of a machine with this key. */
  const machine = (
    key:
      | "with a moment"
      | "with a moment that is no time"
      | "variable"
      | "variable over a moment"
      | "none",
  ) => {
    if (key.includes("a moment"))
      writeCredential({
        tool: "telemetry",
        site: "api.lunamill.ai",
        values: {
          LUNAMILL_TELEMETRY_TOKEN: "lmk_1",
          "signed-in": key.endsWith("no time") ? "soon" : SIGN_IN,
        },
        env,
      });
    return key.startsWith("variable")
      ? { ...env, LUNAMILL_TELEMETRY_TOKEN: "lmk_2" }
      : env;
  };

  beforeEach(() => {
    env.XDG_CONFIG_HOME = join(dir, "config");
    // The test runner turns telemetry off for every other test.
    vi.stubEnv("LUNAMILL_TELEMETRY", "");
    vi.stubEnv("DO_NOT_TRACK", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["with a moment", {}, SIGN_IN],
    ["with a moment", { firstSeen: KEYED }, KEYED],
    ["with a moment", { keyedFrom: KEYED }, SIGN_IN],
    ["with a moment", { sendsFrom: RESUMED }, RESUMED],
    ["with a moment", { firstSeen: NOW, sendsFrom: RESUMED }, NOW],
    ["with a moment", { paused: true }, null],
    ["with a moment", { off: true }, null],
    ["with a moment that is no time", {}, null],
    ["with a moment that is no time", { keyedFrom: KEYED }, KEYED],
    ["variable", {}, null],
    ["variable", { keyedFrom: KEYED }, KEYED],
    ["variable", { sendsFrom: RESUMED }, null],
    ["variable", { keyedFrom: KEYED, sendsFrom: RESUMED }, RESUMED],
    ["variable", { keyedFrom: NOW, sendsFrom: RESUMED }, NOW],
    ["variable", { keyedFrom: KEYED, paused: true }, null],
    ["variable over a moment", {}, null],
    ["variable over a moment", { keyedFrom: KEYED }, KEYED],
    ["none", { keyedFrom: KEYED, sendsFrom: RESUMED }, null],
  ] as const)("with key %s and %o is %s", (key, over, from) => {
    expect(sendingFrom(machine(key), record(over))).toBe(from);
  });

  it.each([
    ["with a moment", {}, {}],
    ["with a moment", { keyedFrom: KEYED }, {}],
    ["with a moment", { paused: true }, { sendsFrom: NOW }],
    ["variable", {}, { keyedFrom: NOW }],
    ["variable", { keyedFrom: KEYED }, { keyedFrom: KEYED }],
    [
      "variable",
      { paused: true, keyedFrom: KEYED, sendsFrom: RESUMED },
      { keyedFrom: KEYED, sendsFrom: NOW },
    ],
    ["none", { keyedFrom: KEYED }, {}],
    ["none", { paused: true, sendsFrom: RESUMED }, { sendsFrom: NOW }],
  ] as const)(
    "a command that runs with key %s turns %o into %o",
    (key, before, after) => {
      writeRecord(env, record(before));

      expect(touch(machine(key), record(before), NOW)).toEqual(record(after));
      expect(readRecord(env, "s1")).toEqual(record(after));
    },
  );

  it("a paused command adds the mark, and changes nothing else", () => {
    const before = { keyedFrom: KEYED, sendsFrom: RESUMED };
    writeRecord(env, record(before));

    touch({ ...machine("variable"), DO_NOT_TRACK: "1" }, record(before), NOW);

    expect(readRecord(env, "s1")).toEqual(record({ ...before, paused: true }));
  });

  it.each(["sendsFrom", "keyedFrom", "namesFrom"])(
    "reads no record whose %s is not a time",
    (field) => {
      writeRecord(env, record({ [field]: "soon" }));
      expect(readRecord(env, "s1")).toBeNull();
    },
  );

  const ON = { state: "on", detail: "skills" } as const;
  const OFF = { state: "off" } as const;
  const STAGES = { state: "on", detail: "stages" } as const;
  const NONE = { state: "none" } as const;
  const LOST = { state: "unreadable", reason: "no lock" } as const;

  it.each([
    ["off", OFF, {}, { off: true }],
    ["off", OFF, { stages: true }, { stages: true, off: true }],
    ["on", ON, {}, {}],
    ["on", ON, { off: true }, { sendsFrom: NOW }],
    ["on", ON, { stages: true }, { namesFrom: NOW }],
    ["with detail: stages", STAGES, {}, { stages: true }],
    [
      "with detail: stages",
      STAGES,
      { off: true },
      { stages: true, sendsFrom: NOW },
    ],
    ["not set up", NONE, { off: true }, { sendsFrom: NOW }],
    ["not set up", NONE, { stages: true }, { namesFrom: NOW }],
    ["unreadable", LOST, {}, {}],
    ["unreadable", LOST, { off: true }, { off: true }],
    ["unreadable", LOST, { stages: true }, { stages: true }],
  ] as const)(
    "a session's own command that finds telemetry %s (%o) turns %o into %o",
    (_, says, before, after) => {
      writeRecord(env, record(before));

      expect(
        found(env, record(before), says, { now: NOW, lifts: true }),
      ).toEqual(record(after));
      expect(readRecord(env, "s1")).toEqual(record(after));
    },
  );

  it.each([
    [OFF, {}, { off: true }],
    [STAGES, {}, { stages: true }],
    [ON, { off: true }, { off: true }],
    [ON, { stages: true }, { stages: true }],
  ] as const)(
    "another session's sweep that finds %o turns %o into %o, taking no mark off",
    (says, before, after) => {
      writeRecord(env, record(before));

      found(env, record(before), says, { now: NOW, lifts: false });

      expect(readRecord(env, "s1")).toEqual(record(after));
    },
  );

  it("keeps what another send wrote in the record while the config was read", () => {
    writeRecord(env, record({ taken: ["a"] }));

    found(env, record(), OFF, { now: NOW, lifts: true });

    expect(readRecord(env, "s1")).toEqual(record({ taken: ["a"], off: true }));
  });

  it("takes a missing repository's name from a command in its own checkout alone", () => {
    writeRecord(env, record({ repo: null }));

    ensureRecord(env, record({ root: join(dir, "other"), repo: "acme/api" }));
    expect(readRecord(env, "s1")).toEqual(record({ repo: null }));

    ensureRecord(env, record());
    expect(readRecord(env, "s1")).toEqual(record());
  });
});
