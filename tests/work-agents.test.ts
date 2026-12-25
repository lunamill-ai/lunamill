// What is sent for a session whose agents each work for a ticket of their
// own: each as a session of its own, with its own windows.
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agentSessionId, type TelemetryEvent } from "@lunamill-ai/telemetry";
import {
  agentsPath,
  newAgent,
  readAgentsAt,
  writeAgentsAt,
  type WorkAgents,
} from "../src/lib/work-agents.mts";
import { readSession } from "../src/lib/usage.mts";
import {
  closeAgents,
  endSession,
  machineSessions,
  sendSession,
  type Window,
} from "../src/telemetry/session-send.mts";
import {
  readRecord,
  writeRecord,
  type SessionRecord,
} from "../src/telemetry/sessions.mts";

const SESSION = "s1";
const at = (minute: number) =>
  `2026-12-20T12:${String(minute).padStart(2, "0")}:00.000Z`;

let dir: string;
let env: Record<string, string | undefined>;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "work-agents-"));
  env = {
    XDG_CONFIG_HOME: join(dir, "config"),
    LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool"),
    LUNAMILL_TELEMETRY_URL: "http://api.test",
    LUNAMILL_TELEMETRY_TOKEN: "lmk_1",
    CLAUDE_CONFIG_DIR: join(dir, "claude"),
  };
  mkdirSync(join(dir, "claude", "projects", "p", SESSION, "subagents"), {
    recursive: true,
  });
  // The test runner turns telemetry off for every other test.
  vi.stubEnv("LUNAMILL_TELEMETRY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

const projects = () => join(dir, "claude", "projects");
const request = (id: string, minute: number) => ({
  type: "assistant",
  timestamp: at(minute),
  requestId: id,
  message: {
    model: "claude-opus-5-5",
    usage: { input_tokens: 10, output_tokens: 1 },
  },
});
const result = (minute: number) => ({
  type: "user",
  timestamp: at(minute),
  message: {
    content: [{ type: "tool_result", tool_use_id: "t", content: "ok" }],
  },
});
const lines = (entries: object[]) =>
  entries.map((e) => JSON.stringify(e)).join("\n");
const own = (entries: object[]) =>
  writeFileSync(join(projects(), "p", `${SESSION}.jsonl`), lines(entries));
const agent = (run: string, entries: object[]) => {
  const file = join(projects(), "p", SESSION, "subagents", `agent-${run}`);
  writeFileSync(`${file}.jsonl`, lines(entries));
  writeFileSync(
    `${file}.meta.json`,
    JSON.stringify({
      agentType: "lunamill-ticket-reader",
      isBuiltIn: false,
      toolUseId: run,
    }),
  );
};
/** A skill the transcript it is in ran. */
const skill = (id: string, minute: number) => [
  {
    ...request(`r-${id}`, minute),
    message: {
      ...request("", minute).message,
      content: [{ type: "tool_use", id, name: "Skill", input: { skill: "x" } }],
    },
  },
  {
    type: "user",
    timestamp: at(minute),
    isMeta: true,
    sourceToolUseID: id,
    message: {
      content: [
        { type: "text", text: "Base directory for this skill: /h/x\n\nGo." },
      ],
    },
  },
];

function record(agents: WorkAgents): SessionRecord {
  const r: SessionRecord = {
    session: SESSION,
    transcript: join(projects(), "p", `${SESSION}.jsonl`),
    root: dir,
    repo: "acme/shop",
    clock: join(dir, `work-clock-${SESSION}`),
    firstSeen: at(0),
    keyedFrom: at(0),
    taken: [],
  };
  writeRecord(env, r);
  writeAgentsAt(agentsPath(r.clock, SESSION), agents);
  return r;
}
const clock = (start: string) =>
  writeFileSync(
    join(dir, `work-clock-${SESSION}`),
    JSON.stringify({
      issue: null,
      batch: ["51", "52"],
      stage: "refine",
      start,
    }),
  );

/** An app that takes everything, and what it was sent. */
function app() {
  const sent: TelemetryEvent[] = [];
  const f = (async (_: string, init: RequestInit) => {
    const { events } = JSON.parse(
      gunzipSync(init.body as Buffer).toString(),
    ) as { events: TelemetryEvent[] };
    sent.push(...events);
    return Response.json(
      { accepted: events.length, duplicates: 0, rejected: [] },
      { status: 202 },
    );
  }) as unknown as typeof fetch;
  return { sent, deps: { fetch: f, cwd: dir } };
}
/** An event's data, whatever its type. */
const data = (e: TelemetryEvent) => e.data as Record<string, unknown>;
const reader = (key: string, minute: number) =>
  newAgent(key, "lunamill-ticket-reader", at(minute));

describe("an agent that works for a ticket", () => {
  const send = async (agents: WorkAgents) => {
    own([result(0), request("own", 2), result(3)]);
    agent("toolu_a", [
      result(4),
      ...skill("toolu_s", 5),
      request("a", 6),
      result(7),
    ]);
    agent("toolu_b", [result(4), request("b", 9), result(10)]);
    const { sent, deps } = app();
    await sendSession(record(agents), { env, windows: [], final: true }, deps);
    return sent;
  };

  it("has its requests, its working time, and its runs sent as a session of its own, and the rest under the session", async () => {
    const sent = await send({ toolu_a: reader("51", 3) });
    const mine = agentSessionId(SESSION, "toolu_a");
    const of = (type: string) =>
      sent
        .filter((e) => e.type === type)
        .map((e) => [e.session, data(e).agent ?? data(e).run ?? e.at]);

    expect(of("session.request")).toEqual([
      [SESSION, at(2)],
      [mine, "toolu_a"],
      [mine, "toolu_a"],
      [SESSION, "toolu_b"],
    ]);
    expect(
      sent
        .filter((e) => e.type === "session.working")
        .map((e) => [e.session, data(e).start, e.at]),
    ).toEqual([
      [SESSION, at(0), at(3)],
      [SESSION, at(4), at(10)],
      [mine, at(4), at(7)],
    ]);
    expect(of("run.started").toSorted()).toEqual(
      [
        [mine, "toolu_a"],
        [mine, "toolu_s"],
        [SESSION, "toolu_b"],
      ].toSorted(),
    );
    expect(
      sent
        .filter((e) => e.type === "run.ended" && e.session === mine)
        .map((e) => data(e).run)
        .toSorted(),
    ).toEqual(["toolu_a", "toolu_s"]);
  });

  it("changes nothing else in those events", async () => {
    const strip = (events: TelemetryEvent[]) =>
      events
        .filter((e) => e.type !== "session.working")
        .map(({ session: _, ...e }) => e);
    const tied = await send({ toolu_a: reader("51", 3) });
    rmSync(join(dir, "spool"), { recursive: true });
    const untied = await send({});

    expect(strip(tied)).toEqual(strip(untied));
    expect(new Set(untied.map((e) => e.session))).toEqual(new Set([SESSION]));
  });

  it("marks what the app took as taken in the session's record, and does not send it again", async () => {
    const sent = await send({ toolu_a: reader("51", 3) });
    expect(readRecord(env, SESSION)!.taken.toSorted()).toEqual(
      sent.map((e) => e.id).toSorted(),
    );

    const again = app();
    await sendSession(
      readRecord(env, SESSION)!,
      { env, windows: [], final: true },
      again.deps,
    );
    expect(again.sent).toEqual([]);
  });
});

describe("the windows of the agents that work for a ticket", () => {
  /** Closes them at a minute, over agents kept between closes. */
  function closer(agents: WorkAgents) {
    let kept = agents;
    return (minute: number): Window[] =>
      closeAgents(
        { read: () => kept, write: (after) => void (kept = after) },
        readSession(projects(), SESSION),
        at(minute),
      );
  }
  const window = (run: string, ticket: string, from: number, to: number) => ({
    start: at(from),
    end: at(to),
    ticket,
    pr: null,
    stage: "refine",
    agent: run,
  });

  it("close where the agent has an entry in them, and the next starts where one ended", () => {
    own([]);
    agent("toolu_a", [request("a", 5)]);
    agent("toolu_b", [request("b", 25)]);
    const close = closer({
      toolu_a: reader("51", 3),
      toolu_b: reader("52", 4),
      toolu_c: reader("52", 4),
    });

    expect(close(10)).toEqual([window("toolu_a", "51", 3, 10)]);
    expect(close(20)).toEqual([]);
    agent("toolu_a", [request("a", 5), request("a2", 25)]);
    expect(close(30)).toEqual([
      window("toolu_a", "51", 10, 30),
      window("toolu_b", "52", 4, 30),
    ]);
  });

  it.each([
    ["on", [window("toolu_a", "51", 3, 10)]],
    ["off", []],
  ])(
    "are read from the machine's transcripts with telemetry %s",
    (telemetry, closed) => {
      own([]);
      agent("toolu_a", [request("a", 5)]);
      execFileSync("git", ["init", "-q", dir]);
      const here = process.cwd();
      process.chdir(dir);
      try {
        vi.stubEnv("LUNAMILL_TELEMETRY", telemetry === "off" ? "off" : "");
        env.LUNAMILL_TELEMETRY = process.env.LUNAMILL_TELEMETRY;
        const sessions = machineSessions(env);
        sessions.agents.write(SESSION, { toolu_a: reader("51", 3) });
        expect(sessions.closeAgents(SESSION, at(10))).toEqual(closed);
      } finally {
        process.chdir(here);
      }
    },
  );

  it("close at the session's last entry when the session ends, each sent once under its agent's session", async () => {
    own([request("own", 2), result(12)]);
    agent("toolu_a", [request("a", 5), result(6)]);
    const r = record({ toolu_a: reader("51", 3) });
    clock(at(1));
    const { sent, deps } = app();

    await endSession(r, env, deps);

    expect(
      sent
        .filter((e) => e.type === "session.work")
        .map((e) => [e.session, e.ticket, e.stage, data(e).start, e.at]),
    ).toEqual([
      [SESSION, null, "refine", at(1), at(12)],
      [agentSessionId(SESSION, "toolu_a"), "51", "refine", at(3), at(12)],
    ]);
    expect(readAgentsAt(agentsPath(r.clock, SESSION)).toolu_a).toMatchObject({
      from: at(12),
      costFrom: at(3),
    });
    // Everything was taken, so a sweep leaves the session alone.
    expect(readRecord(env, SESSION)!.sweptAt).toEqual(expect.any(Number));
  });
});

// lunamill.ai places a request in the window of its session with
// `start < at <= end`, which is what the last test repeats.
describe("a batch, placed as the dashboard places it", () => {
  it("puts every request of each agent on its own ticket, the session's own on none, and overlaps no session's windows", async () => {
    own([request("own1", 2), result(12), request("own2", 20), result(21)]);
    agent("toolu_a", [request("a1", 5), request("a2", 15), result(16)]);
    agent("toolu_b", [request("b1", 6), request("b2", 7), result(8)]);
    const r = record({ toolu_a: reader("51", 3), toolu_b: reader("52", 3) });
    clock(at(1));
    const { sent, deps } = app();
    // A cost note closes every window at 10, and the session's end the rest.
    const path = agentsPath(r.clock, SESSION);
    const windows: Window[] = [
      { start: at(1), end: at(10), ticket: null, pr: null, stage: "refine" },
      ...closeAgents(
        {
          read: () => readAgentsAt(path),
          write: (after) => writeAgentsAt(path, after),
        },
        readSession(projects(), SESSION),
        at(10),
      ),
    ];
    clock(at(10));
    await sendSession(r, { env, windows, final: false }, deps);
    await endSession(readRecord(env, SESSION)!, env, deps);

    const works = sent.filter((e) => e.type === "session.work");
    const placed = sent
      .filter((e) => e.type === "session.request")
      .map((q) => {
        const in_ = works.filter(
          (w) =>
            w.session === q.session &&
            Date.parse(String(data(w).start)) < Date.parse(q.at) &&
            Date.parse(q.at) <= Date.parse(w.at),
        );
        return [data(q).agent, q.at, in_.map((w) => w.ticket)];
      });
    expect(
      placed.toSorted((a, b) => String(a[1]).localeCompare(String(b[1]))),
    ).toEqual([
      [null, at(2), [null]],
      ["toolu_a", at(5), ["51"]],
      ["toolu_b", at(6), ["52"]],
      ["toolu_b", at(7), ["52"]],
      ["toolu_a", at(15), ["51"]],
      [null, at(20), [null]],
    ]);
  });
});

describe("the file of a session's agents", () => {
  it.each(["{", "null", '"text"'])("holds none when it reads %j", (text) => {
    const path = join(dir, "work-agents-s1");
    writeFileSync(path, text);

    expect(readAgentsAt(path)).toEqual({});
  });
});
