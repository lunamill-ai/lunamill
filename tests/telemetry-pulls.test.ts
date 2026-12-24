import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as ids from "@lunamill-ai/telemetry";
import { githubCodeHost } from "../src/code-host/github.mts";
import type { PullHistory, WorkflowRun } from "../src/code-host/types.mts";
import { ghTransport } from "../src/tickets/transport.mts";
import {
  pullEvents,
  readPull,
  readPulls,
  readRuns,
} from "../src/telemetry/pulls.mts";
import { sendPull } from "../src/telemetry/publish.mts";
import { recordPull, recordReadyMoves } from "../src/telemetry/record.mts";
import { Spool } from "../src/telemetry/spool.mts";
import { fakeGh } from "./fake-gh";
import { memoryTickets } from "./memory-tickets";
import { memoryCodeHost } from "./memory-code-host";

const REPO = "acme/widgets";
const A = "a".repeat(40);
const B = "b".repeat(40);

const history = (over: Partial<PullHistory> = {}): PullHistory => ({
  number: 31,
  createdAt: "2026-11-01T09:00:00Z",
  isDraft: false,
  branch: "fix",
  headRepository: REPO,
  commits: [A, B],
  timeline: [],
  ...over,
});

const run = (over: Partial<WorkflowRun> = {}): WorkflowRun => ({
  id: 9001,
  attempt: 1,
  workflow: 71,
  event: "pull_request",
  branch: "fix",
  headRepository: REPO,
  sha: A,
  status: "completed",
  conclusion: "success",
  createdAt: "2026-11-01T09:01:00Z",
  startedAt: "2026-11-01T09:01:00Z",
  updatedAt: "2026-11-01T09:05:00Z",
  ...over,
});

const states = (h: PullHistory) =>
  pullEvents({ history: h, runs: [] }, { repo: REPO, ids })
    .filter((e) => e.type === "pr.state")
    .map((e) => [e.data, e.at]);

describe("a pull request's states", () => {
  it.each([
    [
      "marked ready first",
      [{ kind: "ready", at: "2026-11-01T10:00:00Z" }],
      false,
      true,
    ],
    [
      "made a draft first",
      [{ kind: "draft", at: "2026-11-01T10:00:00Z" }],
      true,
      false,
    ],
    ["with neither, a draft now", [], true, true],
    ["with neither, not a draft now", [], false, false],
  ] as const)(
    "sends opened at its creation, as a draft when %s",
    (_, timeline, isDraft, draft) => {
      expect(states(history({ timeline: [...timeline], isDraft }))[0]).toEqual([
        { state: "opened", draft },
        "2026-11-01T09:00:00.000Z",
      ]);
    },
  );

  it("sends every ready, draft, closed, reopened, and merged entry at its own time", () => {
    const timeline = [
      { kind: "ready", at: "2026-11-01T10:00:00Z" },
      { kind: "draft", at: "2026-11-01T11:00:00Z" },
      { kind: "ready", at: "2026-11-01T12:00:00Z" },
      { kind: "closed", at: "2026-11-02T09:00:00Z" },
      { kind: "reopened", at: "2026-11-02T10:00:00Z" },
      { kind: "closed", at: "2026-11-02T11:00:00Z" },
    ] as const;
    expect(states(history({ timeline: [...timeline] })).slice(1)).toEqual(
      timeline.map((e) => [{ state: e.kind }, new Date(e.at).toISOString()]),
    );
  });

  it("sends no closed at or after a merge, and keeps one before it", () => {
    const timeline = [
      { kind: "closed", at: "2026-11-02T09:00:00Z" },
      { kind: "reopened", at: "2026-11-02T10:00:00Z" },
      { kind: "merged", at: "2026-11-03T09:00:00Z" },
      { kind: "closed", at: "2026-11-03T09:00:00Z" },
    ] as const;
    expect(
      states(history({ timeline: [...timeline] }))
        .slice(1)
        .map(([d]) => (d as { state: string }).state),
    ).toEqual(["closed", "reopened", "merged"]);
  });

  it("gives each state its fact's ID, and no ticket or stage", () => {
    const h = history({
      timeline: [{ kind: "ready", at: "2026-11-01T10:00:00Z" }],
    });
    const [opened, ready] = pullEvents(
      { history: h, runs: [] },
      { repo: REPO, ids },
    );
    expect(opened).toMatchObject({
      id: ids.pullStateId(REPO, 31, "opened", "2026-11-01T09:00:00Z"),
      pr: 31,
      ticket: null,
      stage: null,
    });
    expect(ready!.id).toBe(
      ids.pullStateId(REPO, 31, "ready", "2026-11-01T10:00:00Z"),
    );
  });
});

describe("a pull request's CI runs", () => {
  const ciOf = (runs: WorkflowRun[]) =>
    pullEvents({ history: history(), runs }, { repo: REPO, ids }).filter(
      (e) => e.type === "ci.run",
    );

  it("sends each finished attempt at its finish, with its commit, workflow, and start", () => {
    expect(ciOf([run()])).toEqual([
      expect.objectContaining({
        id: ids.ciRunId(REPO, 9001, 1),
        type: "ci.run",
        at: "2026-11-01T09:05:00.000Z",
        pr: 31,
        ticket: null,
        stage: null,
        data: {
          commit: A,
          workflow: "71",
          start: "2026-11-01T09:01:00.000Z",
          result: "passed",
        },
      }),
    ]);
  });

  it.each([
    ["success", "passed"],
    ["neutral", "passed"],
    ["skipped", "skipped"],
    ["cancelled", "canceled"],
    ["failure", "failed"],
    ["timed_out", "failed"],
    ["startup_failure", "failed"],
  ])("sends a conclusion of %s as %s", (conclusion, result) => {
    expect(ciOf([run({ conclusion })])[0]!.data).toMatchObject({ result });
  });

  it("sends nothing for an attempt that has not finished", () => {
    expect(ciOf([run({ status: "in_progress", conclusion: null })])).toEqual(
      [],
    );
  });

  it("sends each attempt of a run that ran again, with its own start, finish, result, and ID", () => {
    const sent = ciOf([
      run({ attempt: 1, conclusion: "failure" }),
      run({
        attempt: 2,
        startedAt: "2026-11-01T10:00:00Z",
        updatedAt: "2026-11-01T10:04:00Z",
      }),
    ]);
    expect(sent.map((e) => [e.id, e.at, e.data])).toEqual([
      [
        ids.ciRunId(REPO, 9001, 1),
        "2026-11-01T09:05:00.000Z",
        expect.objectContaining({
          result: "failed",
          start: "2026-11-01T09:01:00.000Z",
        }),
      ],
      [
        ids.ciRunId(REPO, 9001, 2),
        "2026-11-01T10:04:00.000Z",
        expect.objectContaining({
          result: "passed",
          start: "2026-11-01T10:00:00.000Z",
        }),
      ],
    ]);
  });
});

describe("reading a pull request's CI runs", () => {
  it("keeps the runs a push or a pull request started on one of its commits, with every earlier attempt", async () => {
    const host = memoryCodeHost([], {
      runs: [
        run({ id: 1 }),
        run({ id: 2, event: "push", sha: B }),
        run({ id: 3, event: "pull_request_target" }),
        run({ id: 4, event: "schedule" }),
        run({ id: 5, sha: "c".repeat(40) }),
        run({ id: 6, attempt: 1, conclusion: "failure" }),
        run({ id: 6, attempt: 2 }),
      ],
    }).codeHost;
    // With no repository for its branch, only its commits can match.
    const runs = await readRuns(host, { branch: "fix" }, [
      history({ headRepository: null }),
    ]);
    expect(runs.get(31)!.map((r) => [r.id, r.attempt])).toEqual([
      [1, 1],
      [2, 1],
      [6, 1],
      [6, 2],
    ]);
  });

  it("gives a run on a commit two pull requests share to the first one read", async () => {
    const host = memoryCodeHost([], {
      runs: [run({ id: 1, branch: "elsewhere" })],
    }).codeHost;
    const runs = await readRuns(host, { since: "2026-11-01T00:00:00Z" }, [
      history({ number: 31 }),
      history({ number: 32 }),
    ]);
    expect([runs.get(31)?.length, runs.get(32)?.length]).toEqual([1, 0]);
  });

  const REPLACED = "c".repeat(40);
  const closed = { kind: "closed", at: "2026-11-02T09:00:00Z" } as const;
  const reopened = { kind: "reopened", at: "2026-11-02T10:00:00Z" } as const;
  const merged = { kind: "merged", at: "2026-11-03T09:00:00Z" } as const;
  const kept = async (h: PullHistory, runs: WorkflowRun[]) =>
    (
      await readRuns(memoryCodeHost([], { runs }).codeHost, { branch: "fix" }, [
        h,
      ])
    )
      .get(h.number)!
      .map((r) => [r.id, r.attempt]);

  it("keeps every attempt of a run on its branch whose commit a force push replaced", async () => {
    expect(
      await kept(history(), [
        run({ id: 1, attempt: 1, sha: REPLACED, conclusion: "failure" }),
        run({ id: 1, attempt: 2, sha: REPLACED }),
      ]),
    ).toEqual([
      [1, 1],
      [1, 2],
    ]);
  });

  it("goes by when a run was created, not by when it was run again", async () => {
    const again = (id: number, createdAt: string, startedAt: string) =>
      run({ id, sha: REPLACED, createdAt, startedAt });
    expect(
      await kept(history({ timeline: [merged] }), [
        again(1, "2026-11-01T09:01:00Z", "2026-11-04T09:00:00Z"),
        again(2, "2026-10-31T09:00:00Z", "2026-11-01T09:01:00Z"),
      ]),
    ).toEqual([[1, 1]]);
  });

  it.each([
    ["the moment it opened", [], "2026-11-01T09:00:00Z"],
    ["the moment it merged", [merged], merged.at],
    ["after it was reopened", [closed, reopened], "2026-11-02T11:00:00Z"],
  ])(
    "keeps a run on a replaced commit that was created %s",
    async (_, timeline, createdAt) => {
      expect(
        await kept(history({ timeline: [...timeline] }), [
          run({ sha: REPLACED, createdAt }),
        ]),
      ).toEqual([[9001, 1]]);
    },
  );

  it.each([
    ["before it opened", [], "2026-11-01T08:59:59Z"],
    ["after it merged", [merged], "2026-11-03T09:00:01Z"],
    ["after it closed", [closed], "2026-11-02T09:00:01Z"],
  ])(
    "leaves out a run on its branch, on another commit, that was created %s",
    async (_, timeline, createdAt) => {
      expect(
        await kept(history({ timeline: [...timeline] }), [
          run({ id: 1, sha: REPLACED, createdAt }),
          run({ id: 2, createdAt }),
        ]),
      ).toEqual([[2, 1]]);
    },
  );

  it.each([
    ["in another repository", REPO, "fork/widgets"],
    ["when both repositories are gone", null, null],
  ])(
    "leaves out a run on a branch of the same name %s, on another commit",
    async (_, ofPull, ofRun) => {
      expect(
        await kept(history({ headRepository: ofPull }), [
          run({ id: 1, sha: REPLACED, headRepository: ofRun }),
          run({ id: 2, headRepository: ofRun }),
        ]),
      ).toEqual([[2, 1]]);
    },
  );

  it("gives a run on a commit two pull requests hold to the one whose branch it ran on", async () => {
    const host = memoryCodeHost([], { runs: [run()] }).codeHost;
    const runs = await readRuns(host, { since: "2026-11-01T00:00:00Z" }, [
      history({ number: 31, branch: "other" }),
      history({ number: 32 }),
    ]);
    expect([runs.get(31)?.length, runs.get(32)?.length]).toEqual([0, 1]);
  });

  it("reads one pull request's history, then the runs on its branch", async () => {
    const { codeHost: host, log } = memoryCodeHost([], {
      histories: [history()],
      runs: [run()],
    });
    const read = await readPull(host, 31);
    expect([read.history.number, read.runs.length]).toEqual([31, 1]);
    expect(log.filter((l) => /pullHistory|workflowRuns/.test(l))).toEqual([
      "pullHistory 31",
      'workflowRuns {"branch":"fix"}',
    ]);
  });

  it("reads every pull request updated since a time, and the runs created since then", async () => {
    const { codeHost: host } = memoryCodeHost([], {
      histories: [
        { ...history({ number: 31 }), updatedAt: "2026-11-20T00:00:00Z" },
        {
          ...history({ number: 30, commits: [B] }),
          updatedAt: "2026-10-01T00:00:00Z",
        },
      ],
      runs: [run({ startedAt: "2026-11-20T09:00:00Z" })],
    });
    const read = await readPulls(host, "2026-11-10T00:00:00Z");
    expect(read.histories.map((h) => h.number)).toEqual([31]);
    expect(read.runs.get(31)?.length).toBe(1);
  });
});

type Fixture = {
  repo: string;
  pr: number;
  answers: {
    pullHistory: unknown;
    workflowRuns: unknown;
    attempts: Record<string, unknown>;
  };
  events: unknown[];
};

describe("the recorded pull requests both repositories test from", () => {
  const fixtures: Fixture[] = JSON.parse(
    readFileSync(
      new URL(
        "../packages/telemetry/fixtures/pull-requests.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );

  it.each(fixtures.map((f) => [`${f.repo}#${f.pr}`, f] as const))(
    "%s: GitHub's recorded answers give exactly the fixture's events",
    async (_, f) => {
      const routes: [RegExp, unknown][] = [
        [/query PullHistory\(/, f.answers.pullHistory],
        [/actions\/runs\?branch=.*&page=1$/, f.answers.workflowRuns],
        ...Object.entries(f.answers.attempts).map(
          ([path, answer]) =>
            [new RegExp(`actions/runs/${path}$`), answer] as [RegExp, unknown],
        ),
      ];
      const host = githubCodeHost({
        transport: ghTransport(fakeGh(routes).run),
        repository: f.repo,
      });
      const read = await readPull(host, f.pr);
      expect(pullEvents(read, { repo: f.repo, ids })).toEqual(f.events);
    },
  );
});

describe("a command's read of its own pull request or ticket", () => {
  let dir: string;
  let env: Record<string, string | undefined>;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "record-pull-"));
    env = {
      XDG_CONFIG_HOME: join(dir, "config"),
      LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool"),
      LUNAMILL_TELEMETRY_URL: "http://api.test",
      LUNAMILL_TELEMETRY_TOKEN: "lmk_secret_1",
    };
    vi.stubEnv("LUNAMILL_TELEMETRY", "");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const queued = () => new Spool(join(dir, "spool")).list().map((q) => q.event);
  const deps = () => ({ send: false, cwd: dir });

  it("queues the pull request's states and CI runs as GitHub records them", async () => {
    const { codeHost } = memoryCodeHost([], {
      histories: [history()],
      runs: [run()],
    });
    await recordPull(codeHost, REPO, 31, env, deps());
    expect(queued().map((e) => [e.id, e.type, e.at])).toEqual([
      [
        ids.pullStateId(REPO, 31, "opened", "2026-11-01T09:00:00Z"),
        "pr.state",
        "2026-11-01T09:00:00.000Z",
      ],
      [ids.ciRunId(REPO, 9001, 1), "ci.run", "2026-11-01T09:05:00.000Z"],
    ]);
  });

  it("queues nothing, throws nothing, and keeps why when the read fails", async () => {
    const { codeHost } = memoryCodeHost([], {
      fail: {
        pullHistory: new Error("Resource not accessible by integration"),
      },
    });
    await expect(
      recordPull(codeHost, REPO, 31, env, deps()),
    ).resolves.toBeUndefined();
    expect(queued()).toEqual([]);
    expect(new Spool(join(dir, "spool")).state().notRecorded).toBe(
      "Resource not accessible by integration",
    );
  });

  it("reads nothing with telemetry off", async () => {
    const { codeHost, log } = memoryCodeHost([], { histories: [history()] });
    await recordPull(
      codeHost,
      REPO,
      31,
      { ...env, LUNAMILL_TELEMETRY: "off" },
      deps(),
    );
    expect(log).toEqual([]);
  });

  it("queues each of a ticket's moves to Ready, with the move's own ID", async () => {
    const { tickets } = memoryTickets([{ number: 12, labels: ["lunamill"] }], {
      readyMoves: [
        { key: "12", at: "2026-11-01T09:00:00Z", column: "Ready" },
        { key: "12", at: "2026-11-02T09:00:00Z", column: "In progress" },
      ],
    });
    const o = {
      repo: REPO,
      key: "12",
      label: "lunamill",
      columns: ["Ready"],
      since: new Date("2026-06-01T00:00:00Z"),
      env,
    };
    expect(await recordReadyMoves(tickets, o, deps())).toBe(true);
    expect(
      queued().map((e) => [e.id, e.type, e.ticket, e.stage, e.data]),
    ).toEqual([
      [
        ids.readyId(REPO, "12", "2026-11-01T09:00:00Z"),
        "ticket.status",
        "12",
        "refine",
        { from: null, to: "ready" },
      ],
    ]);
  });

  it("from Publish, sends the read's events and says nothing went wrong", async () => {
    const { codeHost } = memoryCodeHost([], { histories: [history()] });
    expect(await sendPull(codeHost, REPO, 31, env, deps())).toBeNull();
    expect(queued().map((e) => e.type)).toEqual(["pr.state"]);
  });

  it("from Publish, says why when the read fails", async () => {
    const { codeHost } = memoryCodeHost([], {
      fail: {
        pullHistory: new Error("Resource not accessible by integration"),
      },
    });
    expect(await sendPull(codeHost, REPO, 31, env, deps())).toBe(
      "Resource not accessible by integration",
    );
  });

  it("from Publish, reads nothing with no key", async () => {
    const { codeHost, log } = memoryCodeHost([], { histories: [history()] });
    expect(
      await sendPull(
        codeHost,
        REPO,
        31,
        { ...env, LUNAMILL_TELEMETRY_TOKEN: "" },
        deps(),
      ),
    ).toBeNull();
    expect(log).toEqual([]);
  });

  it("says when the ticket system keeps no record of board moves", async () => {
    const { tickets } = memoryTickets([], { readyMoves: null });
    expect(
      await recordReadyMoves(
        tickets,
        {
          repo: REPO,
          key: "12",
          label: "lunamill",
          columns: ["Ready"],
          since: new Date(0),
          env,
        },
        deps(),
      ),
    ).toBe(false);
  });
});
