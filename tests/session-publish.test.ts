import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, describe, it, vi } from "vitest";
import { END, parse, START } from "../src/follow-ups.mts";
import type { CodeHost } from "../src/code-host/index.mts";
import type { RunFile } from "../src/handoff/index.mts";
import { COMMITS, commitsIn } from "../src/handoff/links.mts";
import type { Asked } from "../src/handoff/requests.mts";
import {
  AGENT_MARK,
  DEFAULT_COLUMNS,
  OWNER_MARK,
} from "../src/lib/work-status.mts";
import {
  ANSWERS,
  CLOUD_MARK,
  nextAnswer,
  nextRepository,
  publish,
  reviewCost,
  ticketMark,
  type PublishDeps,
} from "../src/session-publish.mts";
import { recordRun } from "../src/telemetry/publish.mts";
import { record } from "../src/session-jobs.mts";
import { fakeSettings } from "./fake-gh";
import { memoryCodeHost, REPOSITORY, type PullSeed } from "./memory-code-host";
import { memoryRunner, type MemoryRunnerOptions } from "./memory-runner";
import { memoryTickets } from "./memory-tickets";
import { confirming, network, type Place } from "./network";
import { workState } from "../src/lib/work-status.mts";
import { recordOf } from "../src/tickets/record-comments.mts";
import { HttpError } from "../src/tickets/transport.mts";
import { builtOnce } from "./built-once.ts";

const COMMITTER = {
  name: "factory[bot]",
  email: "1+factory[bot]@example.com",
};
let dir: string;
let work: string;
let base: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync(
    "git",
    [
      "-c",
      `user.name=${COMMITTER.name}`,
      "-c",
      `user.email=${COMMITTER.email}`,
      ...args,
    ],
    { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();

const write = (path: string, text: string) => {
  mkdirSync(dirname(join(work, path)), { recursive: true });
  writeFileSync(join(work, path), text);
};

const start = builtOnce("publish-", (at) => {
  dir = at;
  work = join(dir, "work");
  git(dir, "init", "-q", "-b", "trunk", work);
  write(".github/workflows/ci.yml", "v1\n");
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "first");
  git(dir, "clone", "-q", "--bare", work, join(dir, "origin.git"));
  git(work, "switch", "-q", "-c", "12-add");
  mkdirSync(join(dir, "out"));
  ended();
  return git(work, "rev-parse", "HEAD");
});
beforeEach(() => {
  base = start();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** What the session's job says of how it ended. */
const ended = (dropped: string[] = []) =>
  writeFileSync(join(dir, "out/ended.json"), JSON.stringify({ dropped }));

/** What a session that committed `path` leaves, with the new commit. */
const commits = (path = "a.txt", message = "Add a file") => {
  write(path, "x\n");
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", message);
  git(
    work,
    "bundle",
    "create",
    "-q",
    join(dir, "out/build.bundle"),
    `${base}..12-add`,
  );
  return git(work, "rev-parse", "HEAD");
};

const OPEN: Asked = {
  argv: ["pr", "open", "--title", "Add a thing", "--body-file", "p.md"],
  files: { "p.md": "Closes #12\n\nWhat changed." },
};
const asks = (...list: Asked[]) =>
  writeFileSync(
    join(dir, "out/request.json"),
    JSON.stringify({ version: 1, commands: list }),
  );
const say = (argv: string[], text: string): Asked => ({
  argv: [...argv, "--body-file", "b.md"],
  files: { "b.md": text },
});

function world(
  over: Partial<RunFile> = {},
  o: {
    pulls?: PullSeed[];
    runner?: MemoryRunnerOptions;
    claimed?: boolean;
    ci?: string;
    /** The lines a pull request starts with, and the next repository to
     * build, for a ticket that names several. */
    links?: string[];
    next?: string;
    startFails?: Error;
    /** Why the run's usage was not sent. */
    notSent?: string;
    /** Whether the organization's app reaches the run, and what a call that
     * makes a commit or moves the branch is refused with. */
    app?: boolean;
    refuses?: Error;
  } = {},
) {
  const run: RunFile = {
    version: 1,
    kind: "build",
    repository: REPOSITORY,
    remote: "https://github.com/acme/widgets.git",
    defaultBranch: "trunk",
    base,
    branch: "12-add",
    ticket: "12",
    ref: "#12",
    pull: null,
    round: 0,
    claim: "IC_1",
    committer: COMMITTER,
    ...over,
  };
  const host = memoryCodeHost(o.pulls ?? [], { defaultBranch: "trunk" });
  const runner = memoryRunner(o.runner);
  const tickets = memoryTickets([{ key: "12" }, { key: "13" }]);
  let at = 0;
  const out: string[] = [];
  const pushed: string[] = [];
  const sent: string[] = [];
  const advanced: string[] = [];
  const builds: string[] = [];
  const asked: { argv: string[]; text?: string }[] = [];
  const origin = join(dir, "origin.git");
  const d: PublishDeps = {
    run,
    dir,
    codeHost: Object.assign(host.codeHost, {
      async commitTree({ message, tree, parents }) {
        if (o.refuses) throw o.refuses;
        return git(
          origin,
          ...["commit-tree", tree, "-m", message],
          ...parents.flatMap((p) => ["-p", p]),
        );
      },
      async advance(branch, commit) {
        git(origin, "update-ref", `refs/heads/${branch}`, commit);
        advanced.push(`${branch} ${commit}`);
        if (run.pull !== null)
          host.change(run.pull, {
            head: { sha: commit, branch, repository: REPOSITORY },
          });
      },
    } satisfies Partial<CodeHost>),
    app: o.app
      ? {
          git: (clone, args, input) =>
            execFileSync("git", args, {
              cwd: clone,
              input,
              encoding: "utf8",
            }),
          pushRef: (_, refspec) => void sent.push(refspec),
        }
      : null,
    runner: runner.runner,
    tickets: tickets.tickets,
    linkLines: async () => o.links ?? null,
    next: async () => o.next ?? null,
    async startBuild(name) {
      if (o.startFails) throw o.startFails;
      builds.push(name);
    },
    marker: () => "st_1",
    columns: DEFAULT_COLUMNS,
    async ticket(argv, readFile) {
      const file = argv[argv.indexOf("--body-file") + 1];
      asked.push({
        argv,
        ...(argv.includes("--body-file") ? { text: readFile(file) } : {}),
      });
      return 0;
    },
    pr: {
      repository: REPOSITORY,
      codeHost: host.codeHost,
      runner: runner.runner,
      sleep: async () => {},
      out: () => {},
      readFile: () => "",
      git: () => "",
      settings: fakeSettings,
      startSync: async () => {},
      remote: async () => "origin",
    },
    session: "success",
    reviewRounds: 2,
    now: () => (at += 60_000),
    sleep: async () => {},
    clone: () => join(dir, "origin.git"),
    push(clone, commit, branch) {
      git(clone, "update-ref", `refs/heads/${branch}`, commit);
      pushed.push(`${branch} ${commit}`);
      if (run.pull !== null)
        host.change(run.pull, {
          head: { sha: commit, branch, repository: REPOSITORY },
        });
    },
    claimed: async () => o.claimed ?? true,
    commits: (clone, tip) =>
      commitsIn(git(clone, "log", "-z", COMMITS, `${base}..${tip}`)),
    signIn: async () => {},
    recordRun: async () => (o.notSent ? [`Usage not sent: ${o.notSent}.`] : []),
    sendPull: async () => null,
    out: (line) => out.push(line),
  };
  return {
    d,
    out,
    pushed,
    sent,
    advanced,
    builds,
    asked,
    host,
    runner,
    tickets,
  };
}

/** The last comment on the run's ticket, or its pull request. */
const told = async (w: ReturnType<typeof world>, on: "ticket" | "pull") =>
  on === "ticket"
    ? (await w.tickets.tickets.read("12")).comments.at(-1)?.body
    : (await w.host.codeHost.comments(31)).at(-1)?.body;

describe("a build", () => {
  it("is pushed for a committer whose name git writes another way", async () => {
    commits();
    asks(OPEN);
    const w = world({ committer: { ...COMMITTER, name: "Dave <3" } });

    expect(await publish(w.d)).toBe(0);
    expect(w.pushed).toHaveLength(1);
  });

  it("is pushed and opened as a draft into the default branch", async () => {
    const tip = commits();
    asks(OPEN);
    const w = world();

    await publish(w.d);

    expect(w.pushed).toEqual([`12-add ${tip}`]);
    const [pull] = await w.host.codeHost.listOpen();
    expect(pull).toMatchObject({
      title: "Add a thing",
      head: { branch: "12-add" },
      base: { branch: "trunk" },
    });
  });

  it.each([
    [
      "says why its usage was not sent",
      "fetch failed",
      ["Usage not sent: fetch failed."],
    ],
    ["says nothing of usage that was sent", undefined, []],
  ])("%s", async (_, notSent, lines) => {
    commits();
    asks(OPEN);
    const w = world({}, { notSent });

    expect(await publish(w.d)).toBe(0);
    expect(w.out.filter((l) => l.startsWith("Usage"))).toEqual(lines);
  });

  it("publishes nothing once its claim has ended", async () => {
    commits();
    asks(OPEN);
    const w = world({}, { claimed: false });

    expect(await publish(w.d)).toBe(1);
    expect(w.pushed).toEqual([]);
    expect(await w.host.codeHost.listOpen()).toEqual([]);
  });

  it("is not pushed when it changes a workflow, and the ticket is told", async () => {
    commits(".github/workflows/evil.yml");
    asks(OPEN);
    const w = world();

    expect(await publish(w.d)).toBe(1);

    expect(w.pushed).toEqual([]);
    const [comment] = (await w.tickets.tickets.read("12")).comments;
    expect(comment.body).toMatch(
      /^Not pushed: commit [0-9a-f]{7} changes \.github\/workflows\/evil\.yml, which a build in the cloud can't push\.\nBuild this ticket on your computer: tell a session to work it\./,
    );
  });

  it("tells the ticket when the code host refuses the push", async () => {
    commits();
    asks(OPEN);
    const w = world();
    w.d.push = () => {
      throw new Error("the branch moved on");
    };

    expect(await publish(w.d)).toBe(1);
    expect((await w.tickets.tickets.read("12")).comments[0].body).toContain(
      "Not pushed: the code host refused it: the branch moved on.",
    );
    expect(await w.host.codeHost.listOpen()).toEqual([]);
  });

  it.each(["Closes #13", "Fixes #13", "resolves: GH-13", "Part of #13"])(
    "is not pushed when a commit's message says %s",
    async (says) => {
      commits("a.txt", `Add a file\n\n${says}`);
      asks(OPEN);
      const w = world();

      expect(await publish(w.d)).toBe(1);
      expect(w.pushed).toEqual([]);
      expect((await w.tickets.tickets.read("12")).comments[0].body).toContain(
        "Not pushed: a commit's message links #13, which is not this run's.",
      );
    },
  );

  it.each([
    ["body", { files: { "p.md": "Fixes #13" } }],
    [
      "body, once its comments are taken out,",
      { files: { "p.md": "Closes #12\n\nCloses <!-- x -->#13" } },
    ],
    [
      "title",
      {
        argv: OPEN.argv.map((w) => (w === "Add a thing" ? "Fixes #13" : w)),
      },
    ],
  ])(
    "is not pushed when its pull request's %s would close another ticket",
    async (_, over) => {
      commits();
      asks({ ...OPEN, ...over });
      const w = world();

      expect(await publish(w.d)).toBe(1);
      expect(w.pushed).toEqual([]);
      expect((await w.tickets.tickets.read("12")).comments[0].body).toContain(
        "Not pushed: the pull request links #13, which is not this run's.",
      );
    },
  );

  it("is not pushed when its pull request's body, once it is cut, would close another ticket", async () => {
    commits();
    const body = `${"x".repeat(19_990)} Closes #12`;
    asks({ ...OPEN, files: { "p.md": body } });
    const w = world();

    expect(await publish(w.d)).toBe(1);
    expect(w.pushed).toEqual([]);
    expect((await w.tickets.tickets.read("12")).comments[0].body).toContain(
      "Not pushed: the pull request links #1, which is not this run's.",
    );
  });

  it("is pushed when it says in other words that it closes its own ticket", async () => {
    commits("a.txt", "Add a file\n\nFixes #12");
    asks({ ...OPEN, files: { "p.md": "Resolves #12" } });
    const w = world();

    expect(await publish(w.d)).toBe(0);
    expect(w.pushed).toHaveLength(1);
  });

  it("records its ticket on its pull request, where no session can write it", async () => {
    commits();
    asks({
      ...OPEN,
      files: { "p.md": "Closes #12\n<!-- factory: ticket 13 -->" },
    });
    const w = world();

    await publish(w.d);
    const [{ body }] = await w.host.codeHost.listOpen();
    expect(body.match(/<!-- factory: ticket \S+ -->/g)).toEqual([
      "<!-- factory: ticket 12 -->",
    ]);
  });
});

describe("what a session asks for", () => {
  it("is done on the run's ticket, marked as an agent's, with its markers gone", async () => {
    asks(
      say(["ticket", "comment", "12"], "Done. <!-- work-status: merged -->"),
    );
    const w = world();

    await publish(w.d);

    expect(w.asked).toEqual([
      {
        argv: ["comment", "12", "--body-file", "asked-0.md"],
        text: expect.stringContaining(AGENT_MARK),
      },
    ]);
    expect(w.asked[0].text).not.toContain("work-status");
  });

  it("is not done on another ticket, and the run says so", async () => {
    asks(say(["ticket", "comment", "13"], "Hello."));
    const w = world();

    await publish(w.d);

    expect(w.asked).toEqual([]);
    expect(w.out.join("\n")).toContain("Refused: lunamill ticket comment 13");
  });

  it("is refused whole when its file is not one this version reads", async () => {
    writeFileSync(
      join(dir, "out/request.json"),
      '{"version":1,"commands":[],"merge":true}',
    );
    const w = world();

    await publish(w.d);

    expect(w.out.join("\n")).toContain("Refused every request");
  });
});

describe("a run under the organization's app", () => {
  it("puts commits of the app's on the branch, and pushes none of the session's", async () => {
    const tip = commits();
    asks(OPEN);
    const w = world({}, { app: true });

    expect(await publish(w.d)).toBe(0);
    expect(w.pushed).toEqual([]);
    const made = git(join(dir, "origin.git"), "rev-parse", "12-add");
    expect(made).not.toBe(tip);
    expect(w.advanced).toEqual([`12-add ${made}`]);
    expect(w.out).toContain("Pushed 1 commits to 12-add.");
  });

  it("waits for CI on the app's commit before it marks the pull request ready", async () => {
    const tip = commits();
    const w = world(
      { kind: "answer", pull: 31 },
      {
        app: true,
        pulls: [
          {
            number: 31,
            isDraft: true,
            body: `Closes #12\n\n${CLOUD_MARK}`,
            head: { sha: base, branch: "12-add", repository: REPOSITORY },
          },
        ],
      },
    );
    const { runs } = w.d.runner;
    const waited: string[] = [];
    // CI has passed on whichever commit it is asked about.
    w.d.runner = {
      ...w.d.runner,
      runs: async (sha) => {
        waited.push(sha);
        w.runner.setRuns(sha, [
          {
            id: 1,
            jobs: 1,
            event: "pull_request",
            status: "completed",
            conclusion: "success",
            checksId: 7,
          },
        ]);
        return runs(sha);
      },
    };

    expect(await publish(w.d)).toBe(0);
    const made = git(join(dir, "origin.git"), "rev-parse", "12-add");
    expect(made).not.toBe(tip);
    expect(waited).toEqual([made]);
    expect((await w.d.codeHost.get(31)).isDraft).toBe(false);
  });

  it("pushes nothing, unsigned or not, when the code host refuses the commits", async () => {
    commits();
    asks(OPEN);
    const w = world(
      {},
      { app: true, refuses: new Error("gh: Bad Gateway (HTTP 502)") },
    );

    expect(await publish(w.d)).toBe(1);
    expect([...w.pushed, ...w.advanced]).toEqual([]);
    expect(w.host.log.join("\n")).not.toContain("create");
    expect(await told(w, "ticket")).toContain(
      "Not pushed: the code host refused it: GitHub answered 502 Bad Gateway.",
    );
  });

  it("sends nothing of commits a check refuses, and names the session's own", async () => {
    const tip = commits(".github/workflows/evil.yml");
    asks(OPEN);
    const w = world({}, { app: true });

    expect(await publish(w.d)).toBe(1);
    expect([...w.sent, ...w.advanced]).toEqual([]);
    expect(await told(w, "ticket")).toContain(
      `Not pushed: commit ${tip.slice(0, 7)} changes .github/workflows/evil.yml`,
    );
  });

  it("names the app's commit wherever the session named its own", async () => {
    const tip = commits();
    const short = tip.slice(0, 7);
    const other = "5c162f5";
    // A file's name may hold a commit's ID, and is not what is posted.
    const file = `/tmp/${short}.md`;
    asks(
      {
        argv: ["pr", "open", "--title", `Do ${short}`, "--body-file", file],
        files: { [file]: `Closes #12\n\nIn ${tip}, not ${other}.` },
      },
      say(["ticket", "comment", "12"], `Built in ${short}.`),
      { argv: ["follow-up", "A thing", `Seen in ${short}.`], files: {} },
    );
    const w = world({}, { app: true });

    expect(await publish(w.d)).toBe(0);
    const made = git(join(dir, "origin.git"), "rev-parse", "12-add");
    expect(made).not.toBe(tip);
    const cut = made.slice(0, 7);
    const [{ number }] = await w.d.codeHost.listOpen();
    const pull = await w.d.codeHost.get(number);
    expect(pull.title).toBe(`Do ${cut}`);
    expect(pull.body).toContain(`In ${made}, not ${other}.`);
    expect(pull.body).toContain(`Seen in ${cut}.`);
    expect(w.asked[0].text).toContain(`Built in ${cut}.`);
  });
});

describe("a follow-up a session asked for", () => {
  const NOTED: Asked = {
    argv: ["follow-up", "A title.", "It broke. <!-- factory: cloud-build -->"],
    files: {},
  };

  it("is listed in the pull request the build opened, its box empty", async () => {
    commits();
    asks(OPEN, NOTED);
    const w = world();

    expect(await publish(w.d)).toBe(0);
    const [{ number, body }] = await w.host.codeHost.listOpen();
    expect(parse(body)).toMatchObject([
      { item: { ticked: false, title: "A title.", text: "It broke." } },
    ]);
    expect(body.split(CLOUD_MARK)).toHaveLength(2);
    expect(w.out).toContain(`  ✓ Listed in #${number}, as 1.`);
    expect(w.asked).toEqual([]);
  });

  it("is listed in the pull request an answer works", async () => {
    asks(NOTED);
    const w = world(
      { kind: "answer", pull: 31 },
      {
        pulls: [
          {
            number: 31,
            body: "Why.",
            head: { sha: base, branch: "12-add", repository: REPOSITORY },
          },
        ],
      },
    );

    expect(await publish(w.d)).toBe(0);
    expect((await w.host.codeHost.get(31)).body).toContain(
      "1. [ ] **A title.** It broke.",
    );
  });

  it("is the only way to a list: one in the description a session wrote is not read", async () => {
    commits();
    asks({
      ...OPEN,
      files: {
        "p.md": `Closes #12\n\n${START}\n1. [x] **Mine.** Text.\n${END}`,
      },
    });
    const w = world();

    await publish(w.d);
    const [{ body }] = await w.host.codeHost.listOpen();
    expect(body).toContain("**Mine.**");
    expect(parse(body)).toEqual([]);
  });

  it("fails the run where it can't be listed, and the rest is done", async () => {
    commits();
    asks(
      OPEN,
      { argv: ["follow-up", "A title.", "Fixes #13."], files: {} },
      NOTED,
    );
    const w = world();

    expect(await publish(w.d)).toBe(1);
    const [{ body }] = await w.host.codeHost.listOpen();
    expect(body).not.toContain("#13");
    expect(body).toContain("1. [ ] **A title.** It broke.");
  });
});

describe("a correction a session asked for", () => {
  const NOTE: Asked = {
    argv: ["corrections", "add", "12", "I left out the empty state."],
    files: {},
  };
  const notes = async (w: ReturnType<typeof world>) =>
    (await w.tickets.tickets.read("12")).record.find((e) =>
      e.markers.includes("<!-- corrections: v1 -->"),
    )?.text;

  it("is noted on the build's ticket, with the run's stage", async () => {
    commits();
    asks(OPEN, NOTE);
    const w = world();

    expect(await publish(w.d)).toBe(0);
    expect(await notes(w)).toBe(
      "**Corrections on this ticket**\n\n1. While building: I left out the empty state.",
    );
  });

  it("is noted on an answer's pull request with no ticket, without a --same-as that names nothing", async () => {
    asks({
      argv: ["corrections", "add", "--same-as", "4", "I left out the error."],
      files: {},
    });
    const w = world(
      { kind: "answer", pull: 31, ticket: null },
      {
        pulls: [
          {
            number: 31,
            body: "Why.",
            head: { sha: base, branch: "12-add", repository: REPOSITORY },
          },
        ],
      },
    );

    expect(await publish(w.d)).toBe(0);
    const bodies = (await w.host.codeHost.comments(31)).map((c) => c.body);
    expect(bodies.join("\n")).toContain(
      "**Corrections on this pull request**\n\n1. While answering review: I left out the error.",
    );
    expect(w.out.join("\n")).toContain("Noted without --same-as 4");
  });

  it("is noted when the run's commits are refused", async () => {
    commits(".github/workflows/evil.yml");
    asks(OPEN, NOTE);
    const w = world();

    expect(await publish(w.d)).toBe(1);
    expect(w.pushed).toEqual([]);
    expect(await notes(w)).toContain(
      "1. While building: I left out the empty state.",
    );
  });

  it.each([[["12"]], [["12", ""]], [[""]]])(
    "is not noted with no words, as %j",
    async (words) => {
      commits();
      asks(OPEN, { ...NOTE, argv: ["corrections", "add", ...words] });
      const w = world();

      await publish(w.d);
      expect(w.out.join("\n")).toContain(
        "Refused: lunamill corrections add: Say what was wrong",
      );
      expect(await notes(w)).toBeUndefined();
    },
  );

  it("is not noted on another ticket", async () => {
    commits();
    asks(OPEN, { ...NOTE, argv: ["corrections", "add", "13", "I x."] });
    const w = world();

    await publish(w.d);
    expect(w.out.join("\n")).toContain(
      "Refused: lunamill corrections add 13: 13 is not this run's",
    );
    expect(await notes(w)).toBeUndefined();
    expect(
      w.tickets.comments(13).some((c) => c.body.includes("corrections: v1")),
    ).toBe(false);
  });
});

describe("the next answer", () => {
  const seed = (): PullSeed => ({
    number: 31,
    isDraft: true,
    body: CLOUD_MARK,
    createdAt: "2026-11-01T00:00:00Z",
  });
  const draftAt = (sha: string): PullSeed[] => [
    { ...seed(), head: { sha, branch: "12-add", repository: REPOSITORY } },
  ];
  const red = (tip: string): MemoryRunnerOptions => ({
    runs: {
      [tip]: [
        {
          id: 1,
          jobs: 1,
          event: "pull_request",
          status: "completed",
          conclusion: "failure",
          checksId: 7,
        },
      ],
    },
  });

  it("starts when CI fails on what was pushed", async () => {
    const tip = commits();
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt(base), runner: red(tip) },
    );

    await publish(w.d);

    expect(await w.runner.runner.answersTo(31, "")).toBe(1);
    expect(w.host.pull(31).isDraft).toBe(true);
  });

  it("does not start past the limit, and the pull request is told", async () => {
    const tip = commits();
    const w = world(
      { kind: "answer", pull: 31 },
      {
        pulls: draftAt(base),
        runner: { ...red(tip), answers: { 31: ANSWERS } },
      },
    );

    await publish(w.d);

    expect(await w.runner.runner.answersTo(31, "")).toBe(ANSWERS);
    const comments = await w.host.codeHost.comments(31);
    expect(comments.at(-1)!.body).toContain(
      "This waits for a person: it has had 4 answers.",
    );
  });

  it("is not started, and the draft is marked ready, when CI passes", async () => {
    const tip = commits();
    const green = red(tip);
    green.runs![tip][0].conclusion = "success";
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt(base), runner: green },
    );

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(false);
    expect(await w.runner.runner.answersTo(31, "")).toBe(0);
  });

  const waiting = (tip: string): MemoryRunnerOptions => ({
    runs: {
      [tip]: [
        { ...red(tip).runs![tip][0], status: "in_progress", conclusion: null },
      ],
    },
  });

  it("is not started while CI runs, and the pull request is told after an hour", async () => {
    const tip = commits();
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt(base), runner: waiting(tip) },
    );

    await publish(w.d);

    expect(await w.runner.runner.answersTo(31, "")).toBe(0);
    expect(w.host.pull(31).isDraft).toBe(true);
    expect((await w.host.codeHost.comments(31)).at(-1)!.body).toContain(
      "CI has not finished after an hour",
    );
  });

  it("is told of, and the draft stays, when no check starts", async () => {
    commits();
    const w = world({ kind: "answer", pull: 31 }, { pulls: draftAt(base) });

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(true);
    expect((await w.host.codeHost.comments(31)).at(-1)!.body).toContain(
      "No check has started on this commit",
    );
  });

  it("is waited for with a sign-in made again before an hour, whatever one read says", async () => {
    const tip = commits();
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt(base), runner: waiting(tip) },
    );
    let signed = w.d.now();
    const signIn = async () => void (signed = w.d.now());
    const expired = (run: typeof w.d.runner.runs) => async (sha: string) => {
      if (w.d.now() - signed > 60 * 60_000) throw new Error("Bad credentials");
      return run(sha);
    };
    w.d.signIn = signIn;
    w.d.runner = { ...w.d.runner, runs: expired(w.d.runner.runs) };

    await publish(w.d);

    expect(w.out).not.toContain("Could not read CI: Bad credentials");
    expect((await w.host.codeHost.comments(31)).at(-1)!.body).toContain(
      "CI has not finished after an hour",
    );
  });

  it("is read again when one read of it fails", async () => {
    const tip = commits();
    const green = red(tip);
    green.runs![tip][0].conclusion = "success";
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt(base), runner: green },
    );
    const { runs } = w.d.runner;
    let failed = false;
    w.d.runner = {
      ...w.d.runner,
      async runs(sha) {
        if (failed) return runs(sha);
        failed = true;
        throw new Error("HTTP 502");
      },
    };

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(false);
  });

  it("stays a draft, and is told of, when the code host would close another ticket with it", async () => {
    const tip = commits();
    const green = red(tip);
    green.runs![tip][0].conclusion = "success";
    const [own] = draftAt(base);
    const body = `${CLOUD_MARK}\n${ticketMark("12")}`;
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: [{ ...own, body, closes: ["12", "13"] }], runner: green },
    );

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(true);
    expect((await w.host.codeHost.comments(31)).at(-1)!.body).toContain(
      "This would close #13 when it merges, which is not its ticket, so nothing more is done with it until a person looks.",
    );
  });

  it("is told of what else it would close, and not waited for, when its session left it to its owner", async () => {
    commits();
    asks({ ...OPEN, argv: [...OPEN.argv, "--draft"] });
    const w = world();
    w.d.codeHost = { ...w.d.codeHost, closes: async () => ["12", "13"] };

    await publish(w.d);

    const [{ number }] = await w.host.codeHost.listOpen();
    const bodies = (await w.host.codeHost.comments(number)).map((c) => c.body);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain("This would close #13 when it merges");
  });

  it("is asked of again before it is marked ready, when the code host was slow to say", async () => {
    const tip = commits();
    const green = red(tip);
    green.runs![tip][0].conclusion = "success";
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt(base), runner: green },
    );
    const answers = [["12"], ["12", "13"]];
    w.d.codeHost = { ...w.d.codeHost, closes: async () => answers.shift()! };

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(true);
  });

  it("says nothing of what a person's own pull request would close", async () => {
    commits();
    const [own] = draftAt(base);
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: [{ ...own, body: "A person's.", closes: ["12", "13"] }] },
    );

    await publish(w.d);

    const said = (await w.host.codeHost.comments(31)).map((c) => c.body);
    expect(said.join("\n")).not.toContain("This would close");
  });

  it("is waited for when a sign-in made again fails once", async () => {
    const tip = commits();
    const green = red(tip);
    green.runs![tip][0].conclusion = "success";
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt(base), runner: green },
    );
    let failed = false;
    w.d.signIn = async () => {
      if (failed) return;
      failed = true;
      throw new Error("Could not sign in again.");
    };

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(false);
  });

  it("leaves a person's own draft to them when CI passes", async () => {
    const tip = commits();
    const green = red(tip);
    green.runs![tip][0].conclusion = "success";
    const [own] = draftAt(base);
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: [{ ...own, body: "A person's own draft." }], runner: green },
    );

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(true);
  });

  it("does not mark ready a pull request someone pushed to since", async () => {
    const tip = commits();
    const green = red(tip);
    green.runs![tip][0].conclusion = "success";
    const w = world(
      { kind: "answer", pull: 31 },
      { pulls: draftAt("f".repeat(40)), runner: green },
    );

    await publish(w.d);

    expect(w.host.pull(31).isDraft).toBe(true);
  });

  const asked = (n: number, author = "github-actions[bot]"): PullSeed[] => [
    {
      ...seed(),
      comments: Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        author,
        body: "<!-- review-verdict: changes -->",
        createdAt: "2026-11-02T00:00:00Z",
      })),
    },
  ];
  const answers = async (pulls: PullSeed[]) => {
    const w = world({ kind: "review", pull: 31 }, { pulls });
    await nextAnswer(w.d, 31);
    return w.runner.runner.answersTo(31, "");
  };

  it("follows two reviews that asked for changes, and not a third", async () => {
    expect(await answers(asked(2))).toBe(1);
    expect(await answers(asked(3))).toBe(0);
  });

  it("is not held back by a summary the review did not post", async () => {
    expect(await answers(asked(3, "mallory"))).toBe(1);
  });

  it("does not start on a pull request no build in the cloud opened", async () => {
    expect(await answers([{ ...seed(), body: "A person's." }])).toBe(0);
  });
});

describe("a pull request whose CI passed", () => {
  const passed = () => {
    const tip = commits();
    return {
      pulls: [
        {
          number: 31,
          isDraft: true,
          body: `${CLOUD_MARK}\n${OWNER_MARK}`,
          head: { sha: base, branch: "12-add", repository: REPOSITORY },
        },
      ],
      runner: {
        runs: {
          [tip]: [
            {
              id: 1,
              jobs: 1,
              event: "pull_request",
              status: "completed",
              conclusion: "success",
              checksId: 7,
            },
          ],
        },
      },
    };
  };

  it("stays a draft when the session left it to its owner", async () => {
    const w = world({ kind: "answer", pull: 31 }, passed());
    await publish(w.d);
    expect(w.host.pull(31).isDraft).toBe(true);
    expect(w.out).toContain("It stays a draft for a person to mark ready.");
  });
});

describe("a pull request its session leaves to the owner", () => {
  it.each([
    [["--draft"], true],
    [[], false],
  ])("opened with %j is marked so: %s", async (flags, marked) => {
    commits();
    asks({ ...OPEN, argv: [...OPEN.argv, ...flags] });
    const w = world();
    await publish(w.d);
    const [pull] = await w.host.codeHost.listOpen();
    expect(pull.body.includes(OWNER_MARK)).toBe(marked);
  });
});

describe("what is not pushed", () => {
  const at = (over: Partial<PullSeed> = {}): PullSeed[] => [
    {
      number: 31,
      head: { sha: base, branch: "12-add", repository: REPOSITORY },
      ...over,
    },
  ];

  it("is a build with no pull request asked for, and the ticket is told", async () => {
    commits();
    const w = world();

    expect(await publish(w.d)).toBe(1);
    expect(w.pushed).toEqual([]);
    expect(await told(w, "ticket")).toContain(
      "Not pushed: the session asked for no pull request.",
    );
  });

  it("is a build whose pull request may not be opened, and the ticket is told", async () => {
    commits();
    asks({ ...OPEN, argv: [...OPEN.argv, "--base", "main"] });
    const w = world();

    expect(await publish(w.d)).toBe(1);
    expect(w.pushed).toEqual([]);
    expect(await told(w, "ticket")).toContain(
      "Not pushed: lunamill pr open --title: it can't take --base.",
    );
  });

  it("is what a build that stopped left, which says itself why", async () => {
    commits();
    asks({ argv: ["ticket", "stop", "12", "the gate failed"], files: {} });
    const w = world();

    expect(await publish(w.d)).toBe(0);
    expect(w.pushed).toEqual([]);
    expect(w.asked.map((a) => a.argv)).toEqual([
      ["stop", "12", "the gate failed"],
    ]);
    expect(await told(w, "ticket")).toBeUndefined();
  });

  it("is more than 20 MB of commits, and the ticket is told", async () => {
    asks(OPEN);
    ended(["build.bundle"]);
    const w = world();

    expect(await publish(w.d)).toBe(1);
    expect(await told(w, "ticket")).toContain(
      "Not pushed: its commits are not a file of at most 20 MB.",
    );
  });

  it("is what never arrived, and the ticket is told", async () => {
    rmSync(join(dir, "out/ended.json"));
    const w = world();

    expect(await publish(w.d)).toBe(1);
    expect(await told(w, "ticket")).toContain(
      "What the session left did not arrive, so nothing was done with it.",
    );
  });

  it("is told of when a build left nothing at all", async () => {
    const w = world();

    await publish(w.d);

    expect(await told(w, "ticket")).toContain(
      "The session ended with nothing to push, and did not say why.",
    );
  });

  it("is told of when a build only asked to list a follow-up, which is refused", async () => {
    asks({ argv: ["follow-up", "A title.", "It broke."], files: {} });
    const w = world();

    await publish(w.d);

    expect(await told(w, "ticket")).toContain("nothing to push");
    expect(w.out).toContain(
      "Refused: lunamill follow-up A title.: no pull request",
    );
  });

  it.each([
    ["closed", { state: "closed" }, "#31 is not open any more"],
    [
      "moved on",
      {
        head: { sha: "f".repeat(40), branch: "12-add", repository: REPOSITORY },
      },
      "#31 has a newer commit than the one the session worked from",
    ],
  ] as [string, Partial<PullSeed>, string][])(
    "is an answer to a pull request that has %s, with nothing else done but its stop",
    async (_, over, why) => {
      commits();
      asks(say(["pr", "comment", "31"], "Fixed."), {
        argv: ["follow-up", "A title.", "It broke."],
        files: {},
      });
      const w = world({ kind: "answer", pull: 31 }, { pulls: at(over) });

      expect(await publish(w.d)).toBe(1);
      expect(w.pushed).toEqual([]);
      expect(await told(w, "pull")).toContain(`Not pushed: ${why}.`);
      expect(w.asked).toEqual([]);
      expect((await w.host.codeHost.get(31)).body).not.toContain("A title.");
    },
  );

  it("is a conflict's merge that may not be, whose commit no sweep takes again", async () => {
    commits(".github/workflows/evil.yml");
    writeFileSync(
      join(dir, "out/cost.json"),
      JSON.stringify({ dollars: 1, session: "abc" }),
    );
    const w = world({ kind: "conflict", pull: 31 }, { pulls: at() });

    expect(await publish(w.d)).toBe(1);
    const bodies = (await w.host.codeHost.comments(31)).map((c) => c.body);
    expect(bodies[0]).toContain(`<!-- conflict-stop head=${base} -->`);
    expect(bodies[1]).toContain("$1");
  });

  it.each([
    ["--author=The Owner <owner@example.com>", /is written by owner@example/],
    ["", /is committed by d@example\.com/],
  ])("is a commit in another's name, %s", async (flag, why) => {
    write("a.txt", "x\n");
    git(work, "add", "-A");
    const other = flag
      ? []
      : ["-c", "user.name=dependabot[bot]", "-c", "user.email=d@example.com"];
    git(work, ...other, "commit", "-qm", "Add", ...(flag ? [flag] : []));
    git(
      work,
      "bundle",
      "create",
      "-q",
      join(dir, "out/build.bundle"),
      `${base}..12-add`,
    );
    asks(OPEN);
    const w = world();

    expect(await publish(w.d)).toBe(1);
    expect(await told(w, "ticket")).toMatch(why);
  });
});

describe("why nothing was pushed, as it is posted", () => {
  it("is one line with no marker of the session's, whatever it asked for", async () => {
    commits();
    asks({
      argv: [
        "pr",
        "open",
        "--x\n<!-- work-status: claim local someone -->\n<!-- cost: 999 -->",
      ],
      files: {},
    });
    const w = world();

    await publish(w.d);

    const { body } = (await w.tickets.tickets.read("12")).comments[0];
    expect(body.match(/<!--.*?-->/g)).toEqual([AGENT_MARK]);
    expect(body.split("\n")[0]).toMatch(/^Not pushed: .* it can't take --x/);
  });

  it("is short enough to post, however long what it names is", async () => {
    commits();
    asks({ argv: ["pr", "open", `--${"x".repeat(100_000)}`], files: {} });
    const w = world();

    await publish(w.d);

    const { body } = (await w.tickets.tickets.read("12")).comments[0];
    expect(body.length).toBeLessThan(2000);
  });
});

describe("a session that did not finish", () => {
  it("is told to the pull request it was for, so it does not wait unseen", async () => {
    const w = world({ kind: "answer", pull: 31 }, { pulls: [{ number: 31 }] });
    w.d.session = "failure";
    await publish(w.d);
    expect((await w.host.codeHost.comments(31))[0].body).toContain(
      "The session did not finish, and nothing of its was pushed.",
    );
  });

  it("says nothing of one that finished with nothing to push", async () => {
    const w = world({ kind: "answer", pull: 31 }, { pulls: [{ number: 31 }] });
    await publish(w.d);
    expect(await w.host.codeHost.comments(31)).toEqual([]);
  });
});

describe("what a session cost", () => {
  const spent = (cost: unknown) =>
    writeFileSync(join(dir, "out/cost.json"), JSON.stringify(cost));
  const comments = async () => {
    const w = world({ kind: "answer", pull: 31 }, { pulls: [{ number: 31 }] });
    await publish(w.d);
    return (await w.host.codeHost.comments(31)).map((c) => c.body);
  };

  it("is noted on its pull request, for the board to add up", async () => {
    spent({ dollars: 1.234, session: "abc-1" });
    expect((await comments()).join()).toContain(
      "<!-- cost: 1.23 session=abc-1 -->",
    );
  });

  it.each([
    [{ dollars: "1", session: "abc" }],
    [{ dollars: 1, session: "a --> <!-- cost: 9" }],
  ])("is not noted when it reads %j", async (cost) => {
    spent(cost);
    expect(await comments()).toEqual([]);
  });
});

/** A recordRun that sends with a key, as Publish's does with the secret
 * set, and the events it sent. */
function sending() {
  vi.stubEnv("LUNAMILL_TELEMETRY", "");
  const env = {
    XDG_CONFIG_HOME: join(dir, "config"),
    LUNAMILL_TELEMETRY_SPOOL: join(dir, "spool"),
    LUNAMILL_TELEMETRY_URL: "http://api.test",
    LUNAMILL_TELEMETRY_TOKEN: "lm_key",
  };
  const sent: { type: string; [key: string]: unknown }[] = [];
  const fetch = (async (_: string, init: RequestInit) => {
    sent.push(
      ...(
        JSON.parse(gunzipSync(init.body as Buffer).toString()) as {
          events: typeof sent;
        }
      ).events,
    );
    return new Response(null, { status: 202 });
  }) as unknown as typeof globalThis.fetch;
  const record: PublishDeps["recordRun"] = (d, run, o) =>
    recordRun(d, run, o, env, { fetch });
  return { record, sent };
}

describe("what a run sends with the telemetry key", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("builds no pr.state from its own clock for a build that opens its pull request", async () => {
    commits();
    asks(OPEN, say(["ticket", "comment", "12"], "Opened it."));
    const w = world();
    const { record, sent } = sending();
    w.d.recordRun = record;
    await publish(w.d);
    expect(sent.filter((e) => e.type === "pr.state")).toEqual([]);
  });

  it("states the run's ticket once for the pull request a build opens, whatever ticket the session named", async () => {
    commits();
    asks({ ...OPEN, argv: [...OPEN.argv, "--ticket", "13"] });
    const w = world();
    const { record, sent } = sending();
    w.d.recordRun = record;
    await publish(w.d);
    const [pull] = await w.host.codeHost.listOpen();
    const stated = sent.filter((e) => e.type === "pr.ticket");
    expect(stated).toEqual([
      expect.objectContaining({ ticket: "12", pr: pull!.number, data: {} }),
    ]);
  });

  /** What the Session job left of a session that ran for ten minutes. */
  const used = (over: object = {}) =>
    writeFileSync(
      join(dir, "out/usage.json"),
      JSON.stringify({
        session: "abc-1",
        started: "2026-11-29T12:00:00.000Z",
        ended: "2026-11-29T12:10:00.000Z",
        requests: [
          {
            id: "11111111-1111-5111-8111-111111111111",
            at: "2026-11-29T12:05:00.000Z",
            agent: null,
            model: "claude-opus-5-5",
            input: 1,
            output: 2,
            cacheRead: 3,
            cacheWrite5m: 4,
            cacheWrite1h: 0,
          },
        ],
        runs: [],
        claude: [
          {
            model: "claude-opus-5-5",
            input: 1,
            output: 2,
            cacheRead: 3,
            cacheWrite: 4,
          },
        ],
        ...over,
      }),
    );
  const reviewed = async (session = "success") => {
    const w = world({ kind: "review", pull: 31 }, { pulls: [{ number: 31 }] });
    const { record, sent } = sending();
    w.d.recordRun = record;
    w.d.session = session;
    await reviewCost(w.d);
    return { w, sent };
  };

  it("is a review's requests, its working time, its window tagged review and its pull request, and its end", async () => {
    used();
    const { w, sent } = await reviewed();
    // The spool sends events written in the same millisecond in any order.
    expect(sent.map((e) => e.type).sort()).toEqual([
      "session.request",
      "session.work",
      "session.working",
      "stage.ended",
    ]);
    for (const type of ["session.work", "stage.ended"])
      expect(sent.find((e) => e.type === type)).toMatchObject({
        stage: "review",
        pr: 31,
        ticket: null,
      });
    expect(sent.find((e) => e.type === "stage.ended")!.data).toEqual({
      outcome: "nothing",
    });
    expect(w.out).toEqual([]);
  });

  it("is a stopped run's usage too, with no note", async () => {
    used();
    const { w, sent } = await reviewed("failure");
    expect(await w.host.codeHost.comments(31)).toEqual([]);
    expect(sent.map((e) => e.type).sort()).toEqual([
      "session.request",
      "session.work",
      "session.working",
      "stage.ended",
    ]);
  });

  it("prints that the transcripts could not be read, and sends one total for each model", async () => {
    used({ requests: [] });
    const { w, sent } = await reviewed();
    expect(w.out).toEqual([
      "? This run's transcripts could not be read: its usage is sent as one total for each model.",
    ]);
    expect(sent.find((e) => e.type === "session.usage")!.data).toEqual({
      model: "claude-opus-5-5",
      input: 1,
      cacheWrite5m: 4,
      cacheWrite1h: 0,
      cacheRead: 3,
      output: 2,
    });
  });

  it("prints that the transcripts and Claude Code's own totals differ, from a build's Publish too", async () => {
    used({
      claude: [
        {
          model: "claude-opus-5-5",
          input: 1,
          output: 2,
          cacheRead: 3,
          cacheWrite: 1000,
        },
      ],
    });
    asks(say(["ticket", "stop", "12"], "Needs the owner."));
    const w = world();
    const { record } = sending();
    w.d.recordRun = record;
    await publish(w.d);
    expect(w.out).toContain(
      "? This run's transcripts and Claude Code's own totals differ: 10 tokens against 1,006. Its usage on app.lunamill.ai may be wrong.",
    );
  });
});

describe("the read of a run's pull request", () => {
  /** A read that notes when it ran among what Publish prints. */
  function reading(w: ReturnType<typeof world>, notSent: string | null = null) {
    const reads: [unknown, string, number][] = [];
    w.d.sendPull = async (host, repo, n) => {
      reads.push([host, repo, n]);
      w.out.push(`(read #${n})`);
      return notSent;
    };
    return reads;
  }

  it("reads the pull request a build opened once, after its wait for CI", async () => {
    commits();
    asks(OPEN);
    const w = world();
    const reads = reading(w);
    await publish(w.d);
    const [pull] = await w.host.codeHost.listOpen();
    expect(reads).toEqual([[w.host.codeHost, REPOSITORY, pull!.number]]);
    const ci = w.out.findIndex((l) => l.startsWith("CI "));
    expect(ci).toBeGreaterThan(-1);
    expect(w.out.indexOf(`(read #${pull!.number})`)).toBeGreaterThan(ci);
  });

  it("reads the run's pull request when the run pushed nothing", async () => {
    asks();
    const w = world({ kind: "answer", pull: 31 }, { pulls: [{ number: 31 }] });
    const reads = reading(w);
    await publish(w.d);
    expect(reads).toEqual([[w.host.codeHost, REPOSITORY, 31]]);
  });

  it("reads nothing for a run with no pull request", async () => {
    asks(say(["ticket", "stop", "12"], "Needs the owner."));
    const w = world();
    const reads = reading(w);
    await publish(w.d);
    expect(reads).toEqual([]);
  });

  it("reads nothing for a review", async () => {
    const w = world({ kind: "review", pull: 31 }, { pulls: [{ number: 31 }] });
    const reads = reading(w);
    await reviewCost(w.d);
    expect(reads).toEqual([]);
  });

  it("says why the pull request's history was not sent, and ends as it would have", async () => {
    commits();
    asks(OPEN);
    const w = world();
    reading(w, "Resource not accessible by integration");
    expect(await publish(w.d)).toBe(0);
    expect(w.out).toContain(
      "Pull request history not sent: Resource not accessible by integration.",
    );
  });
});

describe("what a review records", () => {
  const recorded = async (session: string, notSent?: string) => {
    const w = world(
      { kind: "review", pull: 31 },
      { pulls: [{ number: 31 }], ...(notSent ? { notSent } : {}) },
    );
    const calls: unknown[] = [];
    const stub = w.d.recordRun;
    w.d.recordRun = async (...args) => {
      calls.push(args[2]);
      return stub(...args);
    };
    w.d.session = session;
    await reviewCost(w.d);
    return { calls, out: w.out };
  };

  it("is its end with no pull request opened: nothing when its session succeeded", async () => {
    expect((await recorded("success")).calls).toEqual([
      { pull: 31, opened: false, outcome: "nothing" },
    ]);
  });

  it("is its end as failed when its session job did not succeed", async () => {
    expect((await recorded("failure")).calls).toEqual([
      { pull: 31, opened: false, outcome: "failed" },
    ]);
  });

  it("is sent when Publish records a review, even of a commit it no longer heads", async () => {
    const w = world({ kind: "review", pull: 31 }, { pulls: [{ number: 31 }] });
    const calls: unknown[] = [];
    w.d.recordRun = async (...args) => {
      calls.push(args[2]);
      return [];
    };
    await record(w.d, { CONCLUSION: "success" });
    expect(calls).toEqual([{ pull: 31, opened: false, outcome: "nothing" }]);
  });

  it("says why its usage was not sent, as a build's Publish does", async () => {
    const { out } = await recorded(
      "success",
      "https://api.lunamill.ai answered 503",
    );
    expect(out).toEqual([
      "Usage not sent: https://api.lunamill.ai answered 503.",
    ]);
  });
});

describe("the pull request a build opens", () => {
  it("is marked as a cloud build's, whatever the session wrote", async () => {
    commits();
    asks({
      ...OPEN,
      files: {
        "p.md": `Closes #12\n\n${CLOUD_MARK.replace("cloud", "other")} Done.`,
      },
    });
    const w = world();

    await publish(w.d);

    const [pull] = await w.host.codeHost.listOpen();
    expect(pull.body.match(/<!--.*?-->/g)).toEqual([
      CLOUD_MARK,
      ticketMark("12"),
    ]);
  });
});

describe("a build of a ticket across repositories", () => {
  const ACROSS: Partial<RunFile> = {
    others: [{ repository: "acme/web", pull: null, folder: "web" }],
  };
  const PART = "Part of #12";
  const opens = (body: string): Asked => ({
    argv: OPEN.argv,
    files: { "p.md": body },
  });
  const notes = (w: ReturnType<typeof world>) =>
    w.tickets.comments("12").map((c) => c.body);

  it("starts the next repository's build once its pull request is open", async () => {
    commits();
    asks(opens(PART));
    const w = world(ACROSS, { links: [PART], next: "acme/web" });

    expect(await publish(w.d)).toBe(0);
    const [pull] = await w.host.codeHost.listOpen();
    expect(w.builds).toEqual(["acme/web"]);
    expect(notes(w)[0]).toContain(
      `Built in ${REPOSITORY}: ${REPOSITORY}#${pull!.number}. Starting the build in acme/web.`,
    );
    expect(workState(recordOf(w.tickets.comments("12")))).toMatchObject({
      live: null,
      start: { marker: { kind: "started", marker: "st_1" } },
    });
  });

  it("starts none when there is no next repository", async () => {
    commits();
    asks(opens(PART));
    const w = world(ACROSS, { links: [PART] });
    await publish(w.d);
    expect(w.builds).toEqual([]);
    expect(notes(w)).toEqual([]);
  });

  it("starts none when what it built was refused", async () => {
    commits(".github/workflows/evil.yml");
    asks(opens(PART));
    const w = world(ACROSS, { links: [PART], next: "acme/web" });
    await publish(w.d);
    expect(w.builds).toEqual([]);
  });

  it("records a start that is refused as the poller does", async () => {
    commits();
    asks(opens(PART));
    const w = world(ACROSS, {
      links: [PART],
      next: "acme/web",
      startFails: new HttpError(403, "no", "Resource not accessible"),
    });
    await publish(w.d);
    expect(notes(w).at(-1)).toContain(
      "Could not start a build in GitHub Actions: GitHub answered 403 (Resource not accessible).",
    );
  });

  it("links its ticket whether or not the session did", async () => {
    commits();
    asks(opens("What changed."));
    const w = world(ACROSS, { links: [PART, "Depends-On: acme/api#88"] });
    await publish(w.d);
    const [pull] = await w.host.codeHost.listOpen();
    expect(pull!.body).toMatch(
      /^Part of #12\nDepends-On: acme\/api#88\n\nWhat changed\./,
    );
  });

  it("links it once when the session did", async () => {
    commits();
    asks(opens(`${PART}\n\nWhat changed.`));
    const w = world(ACROSS, { links: [PART] });
    await publish(w.d);
    const [pull] = await w.host.codeHost.listOpen();
    expect(pull!.body.match(/Part of #12/g)).toHaveLength(1);
  });

  it.each([
    ["its pull request", () => opens("Closes #12"), "Add a file"],
    ["a commit", () => opens(PART), "Add a file\n\nFixes #12"],
  ])(
    "is not pushed when %s says it closes the ticket",
    async (_, ask, message) => {
      commits("a.txt", message);
      asks(ask());
      const w = world(ACROSS, { links: [PART] });
      expect(await publish(w.d)).toBe(1);
      expect(w.pushed).toEqual([]);
      expect(w.out.join("\n")).toContain(
        "closes #12, which closes itself once every repository of its own has merged",
      );
    },
  );

  it("is not marked ready when the code host would close the ticket with it", async () => {
    commits();
    asks(opens(PART));
    const w = world(ACROSS, { links: [PART] });
    w.host.codeHost.closes = async () => ["12"];
    await publish(w.d);
    const [pull] = await w.host.codeHost.listOpen();
    expect(pull!.isDraft).toBe(true);
    expect(
      w.host
        .pull(pull!.number)
        .comments.map((c) => c.body)
        .join("\n"),
    ).toContain(
      "This would close #12 when it merges, before its other repositories have",
    );
  });
});

describe("the next repository to build", () => {
  const LIST = [
    { name: REPOSITORY, after: [] },
    { name: "acme/web", after: [REPOSITORY] },
  ];
  const next = (
    places: Record<string, Place>,
    o: { by?: string; body?: string } = {},
  ) => {
    const { tickets } = memoryTickets([
      {
        key: "12",
        body:
          o.body ??
          `## Repositories\n\n- ${REPOSITORY}\n- acme/web, after ${REPOSITORY}\n`,
        comments: [confirming(LIST, o.by)],
      },
    ]);
    return nextRepository("12", {
      tickets,
      repository: REPOSITORY,
      reach: network({ [REPOSITORY]: {}, ...places }).reach,
    });
  };

  it("is another one with no pull request, though a list lacks its own new one", async () => {
    expect(await next({ "acme/web": {} })).toBe("acme/web");
  });

  it("is none once every other has one", async () => {
    const pulls = [{ number: 41, body: `Part of ${REPOSITORY}#12` }];
    expect(await next({ "acme/web": { pulls } })).toBeNull();
  });

  it("is none by a list nobody who may confirmed", async () => {
    expect(await next({ "acme/web": {} }, { by: "mallory" })).toBeNull();
  });

  it("is none for a ticket that names only its own", async () => {
    expect(await next({}, { body: "The ask." })).toBeNull();
  });
});
