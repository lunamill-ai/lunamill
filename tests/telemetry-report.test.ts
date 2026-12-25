import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import * as ids from "@lunamill-ai/telemetry";
import type { TelemetryEvent } from "@lunamill-ai/telemetry";
import type {
  CodeHost,
  PullHistory,
  WorkflowRun,
} from "../src/code-host/types.mts";
import { run } from "../src/telemetry/commands.mts";
import { openFromSettings } from "../src/telemetry/report.mts";
import { Spool } from "../src/telemetry/spool.mts";
import { memoryCodeHost } from "./memory-code-host";
import { memoryTickets, type MemoryOptions, type Seed } from "./memory-tickets";
import { repositoryAt, setTelemetry } from "./telemetry-repository";

const NOW = Date.parse("2026-11-30T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(NOW - n * DAY).toISOString();
const A = "a".repeat(40);

let dir: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "telemetry-report-"));
  env = {
    XDG_CONFIG_HOME: join(dir, "config"),
    LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool"),
    LUNAMILL_TELEMETRY_URL: "http://api.test",
    LUNAMILL_TELEMETRY_TOKEN: "lmk_secret_1",
  };
  vi.stubEnv("LUNAMILL_TELEMETRY", "");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A fetch that answers each call in turn, and keeps what it was sent. */
function fakeFetch(...answers: (Response | Error)[]) {
  const calls: RequestInit[] = [];
  const f = (async (_: string, init: RequestInit) => {
    calls.push(init);
    const answer =
      answers.shift() ??
      new Response(
        JSON.stringify({ accepted: 0, duplicates: 0, rejected: [] }),
        {
          status: 202,
        },
      );
    if (answer instanceof Error) throw answer;
    return answer;
  }) as unknown as typeof fetch;
  return { f, calls };
}

const answered = (accepted: number, rejected = 0) =>
  new Response(
    JSON.stringify({
      accepted,
      duplicates: 0,
      rejected: Array.from({ length: rejected }, (_, index) => ({
        index,
        reason: "type is not valid",
      })),
    }),
    { status: 202 },
  );

const sentEvents = (calls: RequestInit[]) =>
  calls.flatMap(
    (init) =>
      (
        JSON.parse(gunzipSync(init.body as Buffer).toString()) as {
          events: TelemetryEvent[];
        }
      ).events,
  );

const labeled = (s: Seed): Seed => ({ labels: ["lunamill"], ...s });
const TICKETS: Seed[] = [
  labeled({ number: 4, state: "closed", closedAt: daysAgo(3) }),
  labeled({
    number: 5,
    state: "closed",
    closedAt: daysAgo(179),
    closedAs: "not planned",
  }),
  labeled({ number: 6, state: "closed", closedAt: daysAgo(181) }),
  { number: 7, labels: ["bug"], state: "closed", closedAt: daysAgo(3) },
  labeled({ number: 8, reopenedAt: daysAgo(400) }),
  labeled({ number: 9 }),
];

const history = (n: number, over: Partial<PullHistory> = {}): PullHistory => ({
  number: n,
  createdAt: daysAgo(2),
  isDraft: false,
  branch: `b${n}`,
  headRepository: "acme/widgets",
  commits: [A],
  timeline: [{ kind: "merged", at: daysAgo(1) }],
  ...over,
});

const ciRun = (over: Partial<WorkflowRun> = {}) => ({
  id: 9001,
  attempt: 1,
  workflow: 71,
  event: "pull_request",
  sha: A,
  status: "completed",
  conclusion: "success",
  createdAt: daysAgo(2),
  startedAt: daysAgo(2),
  updatedAt: daysAgo(2),
  branch: "b31",
  headRepository: "acme/widgets",
  ...over,
});

type Given = {
  argv?: string[];
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  tickets?: Seed[];
  ticketOptions?: MemoryOptions;
  histories?: (PullHistory & { updatedAt?: string })[];
  runs?: ReturnType<typeof ciRun>[];
  kept?: { run: number; name: string; createdAt: string; file: string }[];
  fail?: Partial<Record<keyof CodeHost, Error>>;
  board?: number | null;
  telemetry?: boolean;
};

async function report(given: Given = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const { tickets } = memoryTickets(given.tickets ?? TICKETS, {
    readyMoves: [],
    ...given.ticketOptions,
  });
  const reads = [
    vi.spyOn(tickets, "states"),
    vi.spyOn(tickets, "readyMoves"),
    vi.spyOn(tickets.board!, "read"),
  ];
  const { codeHost, log } = memoryCodeHost([], {
    histories: given.histories ?? [],
    runs: given.runs ?? [],
    kept: given.kept ?? [],
    fail: given.fail,
  });
  const open = vi.fn(async () => ({
    tickets,
    codeHost,
    repository: "acme/widgets",
    type: "github",
    label: "lunamill",
    board: given.board === undefined ? 1 : given.board,
    ready: ["Ready"],
    telemetry: given.telemetry ?? true,
  }));
  const code = await run("telemetry", ["report", ...(given.argv ?? [])], {
    env: given.env ?? env,
    fetch: given.fetch ?? fakeFetch().f,
    now: () => NOW,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    open,
  });
  return { code, out, err, open, log, reads };
}

describe("lunamill telemetry report: what it reads and sends", () => {
  it("sends each labeled ticket closed in the last 180 days, and each reopened one whatever its age", async () => {
    const { f, calls } = fakeFetch();
    await report({ fetch: f, env: { ...env, GITHUB_ACTIONS: "true" } });
    const sent = sentEvents(calls).filter((e) => e.type === "ticket.state");
    expect(
      sent
        .map((e) => [e.ticket, e.data, e.at])
        .sort(([a], [b]) => String(a).localeCompare(String(b))),
    ).toEqual([
      ["4", { state: "completed" }, daysAgo(3)],
      ["5", { state: "not planned" }, daysAgo(179)],
      ["8", { state: "open" }, daysAgo(400)],
    ]);
    const four = sent.find((e) => e.ticket === "4")!;
    expect(four.id).toBe(
      ids.ticketStateId("github", "acme/widgets", "4", "completed", daysAgo(3)),
    );
    expect(four).toMatchObject({
      where: "cloud",
      repo: "acme/widgets",
      pr: null,
      stage: null,
    });
  });

  it("with --pr N, reads that pull request and the runs on its branch, and sends its events", async () => {
    const { f, calls } = fakeFetch();
    const { code, log } = await report({
      argv: ["--pr", "31"],
      fetch: f,
      histories: [history(31), history(32)],
      runs: [ciRun()],
    });
    expect(code).toBe(0);
    const pulls = sentEvents(calls).filter((e) => e.pr !== null);
    expect(pulls.map((e) => [e.pr, e.type, e.data])).toEqual([
      [31, "pr.state", { state: "opened", draft: false }],
      [31, "pr.state", { state: "merged" }],
      [31, "ci.run", expect.objectContaining({ result: "passed" })],
    ]);
    expect(log).toContain('workflowRuns {"branch":"b31"}');
  });

  it("with no pull request named, reads every one updated in the last 14 days", async () => {
    const { f, calls } = fakeFetch();
    const { log } = await report({
      fetch: f,
      histories: [
        { ...history(31), updatedAt: daysAgo(13) },
        { ...history(30), updatedAt: daysAgo(15) },
      ],
    });
    expect([...new Set(sentEvents(calls).flatMap((e) => e.pr ?? []))]).toEqual([
      31,
    ]);
    expect(log).toContain(`pullHistories ${daysAgo(14)}`);
    expect(log).toContain(`workflowRuns {"since":"${daysAgo(14)}"}`);
  });

  it("with --days D, reads the last D days", async () => {
    const { log } = await report({ argv: ["--days", "180"] });
    expect(log).toContain(`pullHistories ${daysAgo(180)}`);
  });
});

describe("lunamill telemetry report: what it prints", () => {
  it("counts every kind, and says how many were new", async () => {
    const { code, out } = await report({
      fetch: fakeFetch(answered(3)).f,
      env: {
        ...env,
        GITHUB_ACTIONS: "true",
        LUNAMILL_BOARD_SYNC: "success",
        LUNAMILL_READY_MOVES: JSON.stringify([
          { key: "4", at: daysAgo(5) },
          { key: "5", at: daysAgo(6) },
        ]),
      },
      histories: [history(31)],
      runs: [ciRun()],
    });
    expect([code, out]).toEqual([
      0,
      [
        "Sent 8 events: 3 ticket states, 2 moves to Ready, 2 pull request states, and 1 CI run. 3 were new to app.lunamill.ai.",
      ],
    ]);
  });

  it("leaves out a kind with none, and writes two kinds with and", async () => {
    const { out } = await report({
      fetch: fakeFetch(answered(0)).f,
      histories: [history(31, { timeline: [] })],
      runs: [ciRun(), ciRun({ id: 9002 })],
      tickets: [],
    });
    expect(out).toEqual([
      "Sent 3 events: 1 pull request state and 2 CI runs. 0 were new to app.lunamill.ai.",
    ]);
  });

  it("writes one kind alone, and a count of one in the singular", async () => {
    const { out } = await report({
      fetch: fakeFetch(answered(1)).f,
      tickets: [labeled({ number: 9 })],
      ticketOptions: {
        readyMoves: [{ key: "9", at: daysAgo(1), column: "Ready" }],
      },
    });
    expect(out).toEqual([
      "Sent 1 event: 1 move to Ready. 1 was new to app.lunamill.ai.",
    ]);
  });

  it("says how many the app rejected", async () => {
    const { code, out } = await report({
      fetch: fakeFetch(answered(1, 2)).f,
      tickets: [TICKETS[0]!, labeled({ number: 9 })],
      histories: [history(31, { timeline: [] })],
    });
    expect([code, out]).toEqual([
      0,
      [
        "Sent 2 events: 1 ticket state and 1 pull request state. 1 was new to app.lunamill.ai. It rejected 2.",
      ],
    ]);
  });

  it("says when there is nothing to send, and sends nothing", async () => {
    const { f, calls } = fakeFetch();
    const { code, out } = await report({ fetch: f, tickets: [] });
    expect([code, out]).toEqual([0, ["No events to send."]]);
    expect(calls).toEqual([]);
  });

  it.each([
    ["no key", () => ({ ...env, LUNAMILL_TELEMETRY_TOKEN: "" })],
    ["telemetry off", () => ({ ...env, LUNAMILL_TELEMETRY: "off" })],
  ])("reads nothing and sends nothing with %s", async (_, given) => {
    const { f, calls } = fakeFetch();
    const { code, out, open } = await report({ env: given(), fetch: f });
    expect([code, out]).toEqual([0, ["Telemetry is off: sent nothing."]]);
    expect(open).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
});

describe("lunamill telemetry report: a read that fails", () => {
  it("says which read failed, sends what the others gave, and fails", async () => {
    const { f, calls } = fakeFetch();
    const { code, out, err } = await report({
      fetch: f,
      board: null,
      ticketOptions: { fail: { read: new Error("GitHub said no.\nmore") } },
      histories: [history(31, { timeline: [] })],
    });
    expect(code).toBe(1);
    expect(err).toEqual([
      "✗ Could not read the ticket states: GitHub said no.",
    ]);
    expect(out).toEqual([
      "Sent 1 event: 1 pull request state. 0 were new to app.lunamill.ai.",
    ]);
    expect(sentEvents(calls)).toHaveLength(1);
  });

  it("reads no CI run, and says nothing of them, when the pull requests cannot be read", async () => {
    const { code, err, log } = await report({
      fail: {
        pullHistories: new Error("Resource not accessible by integration"),
      },
    });
    expect(code).toBe(1);
    expect(err).toEqual([
      "✗ Could not read the pull requests: Resource not accessible by integration.",
    ]);
    expect(log.some((l) => l.startsWith("workflowRuns"))).toBe(false);
  });

  it("says the pull requests when pull request N cannot be read", async () => {
    const { err } = await report({ argv: ["--pr", "77"] });
    expect(err).toEqual([
      "✗ Could not read the pull requests: pull request #77 was not found.",
    ]);
  });

  it("says the CI runs when only they cannot be read, and still sends the pull request's states", async () => {
    const { f, calls } = fakeFetch();
    const { code, err } = await report({
      fetch: f,
      histories: [history(31)],
      fail: {
        workflowRuns: new Error("Resource not accessible by integration"),
      },
      tickets: [],
    });
    expect(code).toBe(1);
    expect(err).toEqual([
      "✗ Could not read the CI runs: Resource not accessible by integration.",
    ]);
    expect(sentEvents(calls).map((e) => e.type)).toEqual([
      "pr.state",
      "pr.state",
    ]);
  });

  // The report's own spool goes under TMPDIR, kept apart from other files'.
  beforeEach(() => vi.stubEnv("TMPDIR", dir));
  const leftovers = () =>
    readdirSync(dir).filter((n) => n.startsWith("lunamill-report-"));
  /** An event the machine's own commands queued, waiting to be sent. */
  const queued = () => {
    const machine = new Spool(join(dir, "spool"));
    const waiting = {
      id: "0b6f3d2e-1c4a-4b5e-9f00-123456789abc",
      v: 1,
      type: "ticket.status",
      at: daysAgo(1),
      where: "local",
      repo: "acme/widgets",
      ticket: "12",
      pr: null,
      stage: "build",
      session: null,
      lunamill: null,
      skills: null,
      data: { from: null, to: "claimed" },
    } as TelemetryEvent;
    machine.add(waiting, NOW);
    return { machine, waiting };
  };

  it("neither sends nor removes an event waiting on the machine when it sends", async () => {
    const { machine, waiting } = queued();
    const { f, calls } = fakeFetch();
    expect((await report({ fetch: f })).code).toBe(0);
    expect(sentEvents(calls).map((e) => e.id)).not.toContain(waiting.id);
    expect(machine.list().map((q) => q.event)).toEqual([waiting]);
    expect(leftovers()).toEqual([]);
  });

  it.each([
    [
      "refuses the request",
      () => new Response(null, { status: 500 }),
      "✗ http://api.test answered 500. Sent 0 events before it.",
    ],
    [
      "cannot be reached",
      () => new TypeError("fetch failed"),
      "✗ could not reach http://api.test: fetch failed. Sent 0 events before it.",
    ],
  ])(
    "fails with the reason when the app %s, keeps nothing for later, and leaves the machine's own events",
    async (_, answer, line) => {
      const { machine, waiting } = queued();
      const { code, err } = await report({ fetch: fakeFetch(answer()).f });
      expect([code, err]).toEqual([1, [line]]);
      expect(machine.list().map((q) => q.event)).toEqual([waiting]);
      expect(leftovers()).toEqual([]);
    },
  );
});

describe("lunamill telemetry report: in a repository whose telemetry is off", () => {
  it("is told so by the repository's config", async () => {
    const root = repositoryAt(join(dir, "repo"), "telemetry: true\n");
    const here = process.cwd();
    process.chdir(root);
    onTestFinished(() => process.chdir(here));
    expect((await openFromSettings()).telemetry).toBe(true);

    setTelemetry(root, "telemetry: false\n");
    expect((await openFromSettings()).telemetry).toBe(false);
  });

  const actions = {
    GITHUB_ACTIONS: "true",
    LUNAMILL_BOARD_SYNC: "success",
    LUNAMILL_READY_MOVES: JSON.stringify([{ key: "12", at: daysAgo(5) }]),
  };

  it.each([
    ["by hand", [], {}],
    ["for one pull request", ["--pr", "31"], {}],
    ["for some days", ["--days", "2"], {}],
    ["in the Report job", [], actions],
  ])("reads and sends nothing, and says so, %s", async (_, argv, over) => {
    const { f, calls } = fakeFetch();
    const { code, out, err, log, reads } = await report({
      argv,
      env: { ...env, ...over },
      fetch: f,
      histories: [history(31)],
      runs: [ciRun()],
      kept: [
        {
          run: 1,
          name: "lunamill-unsent-build",
          createdAt: daysAgo(1),
          file: "[]",
        },
      ],
      telemetry: false,
    });

    expect([code, out, err]).toEqual([
      0,
      ["Telemetry is off: sent nothing."],
      [],
    ]);
    expect(calls).toEqual([]);
    expect(log).toEqual([]);
    for (const read of reads) expect(read).not.toHaveBeenCalled();
  });
});

describe("lunamill telemetry report: moves to Ready", () => {
  const actions = (over: Record<string, string | undefined>) => ({
    ...env,
    GITHUB_ACTIONS: "true",
    ...over,
  });

  it("sends each move the board sync handed over, with stage refine and the move's own ID", async () => {
    const { f, calls } = fakeFetch();
    await report({
      fetch: f,
      tickets: [],
      env: actions({
        LUNAMILL_BOARD_SYNC: "success",
        LUNAMILL_READY_MOVES: JSON.stringify([
          { key: "12", at: daysAgo(5) },
          { key: "acme/app#3", at: daysAgo(6) },
          { key: "13", at: daysAgo(181) },
        ]),
      }),
    });
    expect(
      sentEvents(calls).map((e) => [e.id, e.ticket, e.at, e.stage, e.data]),
    ).toEqual([
      [
        ids.readyId("acme/widgets", "12", daysAgo(5)),
        "12",
        daysAgo(5),
        "refine",
        { from: null, to: "ready" },
      ],
      [
        ids.readyId("acme/app", "3", daysAgo(6)),
        "acme/app#3",
        daysAgo(6),
        "refine",
        { from: null, to: "ready" },
      ],
    ]);
  });

  it.each([
    [
      "a failed board sync",
      "the board sync failed",
      { LUNAMILL_BOARD_SYNC: "failure" },
    ],
    [
      "no moves handed over",
      "the board sync did not hand them over",
      { LUNAMILL_BOARD_SYNC: "success" },
    ],
    [
      "moves that are not a list",
      "the board sync did not hand them over",
      { LUNAMILL_BOARD_SYNC: "success", LUNAMILL_READY_MOVES: '{"key":"1"}' },
    ],
  ])("says why for %s, and goes on", async (_, reason, over) => {
    const { code, err, out } = await report({ env: actions(over) });
    expect(code).toBe(1);
    expect(err).toEqual([`✗ Could not read the board's moves: ${reason}.`]);
    expect(out).toEqual([
      "Sent 3 events: 3 ticket states. 0 were new to app.lunamill.ai.",
    ]);
  });

  it.each([
    [
      "an empty list",
      { LUNAMILL_BOARD_SYNC: "success", LUNAMILL_READY_MOVES: "[]" },
    ],
    ["a skipped sync", { LUNAMILL_BOARD_SYNC: "skipped" }],
    ["a canceled sync", { LUNAMILL_BOARD_SYNC: "cancelled" }],
  ])("sends no moves and prints no line about them for %s", async (_, over) => {
    const { code, err } = await report({ env: actions(over) });
    expect([code, err]).toEqual([0, []]);
  });

  it("outside GitHub Actions, reads the moves with the person's sign-in once it can see the board", async () => {
    const { f, calls } = fakeFetch();
    const { code } = await report({
      fetch: f,
      tickets: [labeled({ number: 12 })],
      ticketOptions: {
        readyMoves: [{ key: "12", at: daysAgo(2), column: "Ready" }],
      },
    });
    expect(code).toBe(0);
    expect(sentEvents(calls).map((e) => [e.type, e.ticket])).toEqual([
      ["ticket.status", "12"],
    ]);
  });

  it("says the sign-in can't see the board, names it, and goes on", async () => {
    const { code, err, out } = await report({
      board: 7,
      ticketOptions: {
        fail: { board: new Error("Could not resolve to a ProjectV2") },
      },
    });
    expect(code).toBe(1);
    expect(err).toEqual([
      "✗ Could not read the board's moves: your sign-in can't see board 7.",
    ]);
    expect(out).toEqual([
      "Sent 3 events: 3 ticket states. 0 were new to app.lunamill.ai.",
    ]);
  });

  it("reads no moves and prints no line about them with the board part off", async () => {
    const { code, err } = await report({
      board: null,
      ticketOptions: { fail: { board: new Error("no board") } },
    });
    expect([code, err]).toEqual([0, []]);
  });
});

describe("lunamill telemetry report: cloud runs whose send failed", () => {
  const actions = () => ({ ...env, GITHUB_ACTIONS: "true" });
  const event = (id: string, over: Partial<TelemetryEvent> = {}) =>
    JSON.stringify({
      id,
      v: ids.SCHEMA_VERSION,
      type: "session.work",
      at: daysAgo(3),
      where: "cloud",
      repo: "acme/widgets",
      ticket: "12",
      pr: null,
      stage: "build",
      session: "s1",
      lunamill: "0.9.0",
      skills: "abc123abc123",
      data: { start: daysAgo(4) },
      ...over,
    });
  const A1 = "11111111-1111-5111-8111-111111111111";
  const A2 = "22222222-2222-5222-8222-222222222222";
  const A3 = "33333333-3333-5333-8333-333333333333";
  const kept = (run: number, days: number, ...events: string[]) => ({
    run,
    name: "lunamill-unsent-build",
    createdAt: daysAgo(days),
    file: `[${events.join(",")}]`,
  });

  it("sends the events each run of the last 14 days kept, as they were made, and counts them last", async () => {
    const { f, calls } = fakeFetch();
    const { code, out, log } = await report({
      fetch: f,
      tickets: [],
      env: actions(),
      kept: [
        kept(9001, 3, event(A1), event(A2)),
        kept(9002, 13, event(A3)),
        kept(9003, 15, event(A3)),
      ],
    });

    expect(code).toBe(0);
    expect(sentEvents(calls).map((e) => e.id)).toEqual([A1, A2, A3]);
    expect(sentEvents(calls)[0]).toMatchObject({
      type: "session.work",
      lunamill: "0.9.0",
      skills: "abc123abc123",
      session: "s1",
      ticket: "12",
    });
    expect(out).toEqual([
      "Sent 3 events: 3 kept from 2 cloud runs. 0 were new to app.lunamill.ai.",
    ]);
    expect(log.filter((l) => l.startsWith("keptFiles"))).toHaveLength(1);
  });

  it("reads the files every kind of cloud run kept", async () => {
    const ids = [
      A1,
      A2,
      A3,
      "44444444-4444-5444-8444-444444444444",
      "55555555-5555-5555-8555-555555555555",
    ];
    const { f, calls } = fakeFetch();
    await report({
      fetch: f,
      tickets: [],
      env: actions(),
      kept: ["build", "answer", "conflict", "dependency", "review"].map(
        (kind, i) => ({
          ...kept(9001 + i, 1, event(ids[i]!)),
          name: `lunamill-unsent-${kind}`,
        }),
      ),
    });

    expect(
      sentEvents(calls)
        .map((e) => e.id)
        .sort(),
    ).toEqual(ids);
  });

  it("reads the runs of the last D days with --days D, and writes one event from one run so", async () => {
    const { out } = await report({
      argv: ["--days", "2"],
      tickets: [labeled({ number: 4, state: "closed", closedAt: daysAgo(3) })],
      env: actions(),
      kept: [kept(9001, 1, event(A1)), kept(9002, 3, event(A2))],
    });

    expect(out).toEqual([
      "Sent 2 events: 1 ticket state and 1 kept from 1 cloud run. 0 were new to app.lunamill.ai.",
    ]);
  });

  it.each([
    ["with --pr N", ["--pr", "31"], actions],
    ["outside GitHub Actions", [], () => env],
  ])("reads none %s", async (_, argv, given) => {
    const { log, err } = await report({
      argv,
      env: given(),
      tickets: [],
      histories: [history(31)],
      kept: [kept(9001, 1, event(A1))],
      fail: { keptFiles: new Error("HTTP 403") },
    });

    expect(log.filter((l) => l.startsWith("keptFiles"))).toEqual([]);
    expect(err).toEqual([]);
  });

  it("says the kept runs could not be read, and goes on", async () => {
    const { code, err, out } = await report({
      env: actions(),
      fail: { keptFiles: new Error("HTTP 403: Resource not accessible.") },
    });

    expect(code).toBe(1);
    expect(err).toEqual([
      "✗ Could not read the kept cloud runs: HTTP 403: Resource not accessible.",
    ]);
    expect(out).toEqual([
      "Sent 3 events: 3 ticket states. 0 were new to app.lunamill.ai.",
    ]);
  });

  it("says so of a kept file that is not a list of events, and sends the rest", async () => {
    const { f, calls } = fakeFetch();
    const { code, err } = await report({
      fetch: f,
      tickets: [],
      env: actions(),
      kept: [kept(9001, 1, event(A1)), { ...kept(9002, 1), file: "{" }],
    });

    expect(code).toBe(1);
    expect(err).toEqual([
      expect.stringMatching(/^✗ Could not read the kept cloud runs: .+\.$/),
    ]);
    expect(sentEvents(calls).map((e) => e.id)).toEqual([A1]);
  });
});
