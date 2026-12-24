// Making a session's commits again as the app. Git is real: the code host is
// a bare repository, whose own `commit-tree` answers for the API.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { remake, withNewIds, type Remake } from "../src/handoff/remake.mts";
import { builtOnce } from "./built-once.ts";

const TRAILER = "Co-authored-by: Claude <noreply@anthropic.com>";
const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Claude",
  GIT_AUTHOR_EMAIL: "noreply@anthropic.com",
  GIT_COMMITTER_NAME: "app[bot]",
  GIT_COMMITTER_EMAIL: "app@example.com",
};
const run = (cwd: string, args: string[], input?: string) =>
  execFileSync("git", args, {
    cwd,
    input,
    encoding: "utf8",
    // The code host's commits are never the session's, byte for byte.
    env:
      args[0] === "commit-tree" ? { ...ENV, GIT_AUTHOR_NAME: "app[bot]" } : ENV,
    stdio: "pipe",
  });

let dir: string;
let work: string;
let base: string;
const git = (...args: string[]) => run(work, args).trim();
const host = (...args: string[]) => run(join(dir, "host.git"), args).trim();

const start = builtOnce("remake-", (at) => {
  dir = at;
  work = join(dir, "work");
  run(dir, ["init", "-q", "-b", "trunk", work]);
  writeFileSync(join(work, "a.txt"), "one\n");
  git("add", "-A");
  git("commit", "-qm", "First");
  base = git("rev-parse", "HEAD");
  run(dir, ["clone", "-q", "--bare", work, "host.git"]);
  git("switch", "-qc", "12-add");
});
beforeEach(start);
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Commits a file on the checkout's branch, and gives the commit's ID. */
const commit = (message: string, file = "a.txt") => {
  writeFileSync(join(work, file), `${message}\n`);
  git("add", "-A");
  git("commit", "-qm", message);
  return git("rev-parse", "HEAD");
};

/** A 502, or any other answer, as the code host's CLI words it. */
const answer = (status: number) => new Error(`gh: No (HTTP ${status})`);

/** What a run gives `remake`. `fails` says what a call is refused with. */
function made(
  over: Partial<Remake> = {},
  fails: (call: string) => Error | undefined = () => undefined,
) {
  const calls: string[] = [];
  const waits: number[] = [];
  const out: string[] = [];
  const call = (name: string) => {
    calls.push(name);
    const error = fails(name);
    if (error) throw error;
  };
  const again = () =>
    remake({
      git: (args, input) => run(work, args, input),
      pushRef(refspec) {
        call(refspec.startsWith(":") ? "remove" : "send");
        git("push", "-q", join(dir, "host.git"), refspec);
      },
      codeHost: {
        async commitTree({ message, tree, parents }) {
          call("commit");
          return host(
            ...["commit-tree", tree, "-m", message],
            ...parents.flatMap((p) => ["-p", p]),
          );
        },
        async advance(branch, sha) {
          call("branch");
          host("update-ref", `refs/heads/${branch}`, sha);
        },
      },
      tip: git("rev-parse", "HEAD"),
      base,
      defaultBranch: "trunk",
      branch: "12-add",
      sleep: async (ms) => void waits.push(ms),
      out: (line) => void out.push(line),
      ...over,
    });
  return { again, calls, waits, out };
}

const refs = () => host("for-each-ref", "--format=%(refname)").split("\n");
const message = (commit: string) => host("log", "-1", "--format=%B", commit);

describe("a session's commits made again", () => {
  it("have the same files, in the same order, and a merge keeps the default branch's commit", async () => {
    const one = commit("Add one", "one.txt");
    git("switch", "-q", "trunk");
    const trunk = commit("Meanwhile", "trunk.txt");
    git("push", "-q", join(dir, "host.git"), "trunk");
    git("switch", "-q", "12-add");
    git("merge", "-q", "--no-ff", "-m", "Merge trunk", "trunk");
    const merge = git("rev-parse", "HEAD");
    const last = commit("Add two", "two.txt");

    const { tip, ids } = await made().again();

    expect(host("rev-parse", "refs/heads/12-add")).toBe(tip);
    expect([...ids.keys()]).toEqual([one, merge, last]);
    const parents = (id: string) => host("log", "-1", "--format=%P", id);
    expect(parents(ids.get(one)!)).toBe(base);
    expect(parents(ids.get(merge)!)).toBe(`${ids.get(one)} ${trunk}`);
    expect(parents(tip)).toBe(ids.get(merge));
    for (const [old, now] of ids)
      expect(host("rev-parse", `${now}^{tree}`)).toBe(
        git("rev-parse", `${old}^{tree}`),
      );
  });

  it("start after a commit that is already on the pull request", async () => {
    const there = commit("Already there");
    commit("Fix it");

    const { tip, ids } = await made({ base: there }).again();

    expect(ids.size).toBe(1);
    expect(host("log", "-1", "--format=%P", tip)).toBe(there);
  });

  it.each([
    ["one line", "Add it", `Add it\n\n${TRAILER}`],
    [
      "a body and a trailer",
      "Add it\n\nWhy.\n\nRefs: #12",
      `Add it\n\nWhy.\n\nRefs: #12\n${TRAILER}`,
    ],
    [
      "a line of dashes",
      "Add it\n\nOne part.\n---\nAnother.",
      `Add it\n\nOne part.\n---\nAnother.\n\n${TRAILER}`,
    ],
    [
      "the line already, in another case",
      "Add it\n\nCo-Authored-By: Claude <noreply@anthropic.com>",
      "Add it\n\nCo-Authored-By: Claude <noreply@anthropic.com>",
    ],
  ])("name Claude as co-author, with %s", async (_, written, posted) => {
    commit(written);

    const { tip } = await made().again();
    expect(message(tip)).toBe(posted);
  });

  it("name an earlier one of them by its new ID", async () => {
    const first = commit("Add it");
    commit(`Fix what ${first.slice(0, 7)} broke`);

    const { tip, ids } = await made().again();
    expect(message(tip)).toContain(
      `Fix what ${ids.get(first)!.slice(0, 7)} broke`,
    );
  });
});

describe("a call the code host does not take", () => {
  it.each([
    ["send", answer(502)],
    ["commit", answer(500)],
    ["branch", new Error("read ECONNRESET")],
  ])("is made three more times, 15 seconds apart: %s", async (which, error) => {
    commit("Add it");
    const { again, calls, waits } = made({}, (call) =>
      call === which ? error : undefined,
    );

    await expect(again()).rejects.toBe(error);
    expect(calls.filter((c) => c === which)).toHaveLength(4);
    expect(waits).toEqual([15_000, 15_000, 15_000]);
    expect(refs()).toEqual(["refs/heads/trunk"]);
  });

  it("goes on once it is taken", async () => {
    commit("Add it");
    let failing = 2;
    const { again } = made({}, (call) =>
      call === "commit" && failing-- > 0 ? answer(502) : undefined,
    );

    const { tip } = await again();
    expect(host("rev-parse", "refs/heads/12-add")).toBe(tip);
  });

  it("is not made again when the code host refuses it", async () => {
    commit("Add it");
    const error = answer(422);
    const { again, calls, waits } = made({}, (call) =>
      call === "branch" ? error : undefined,
    );

    await expect(again()).rejects.toBe(error);
    expect(calls).toEqual(["send", "commit", "branch", "remove"]);
    expect(waits).toEqual([]);
    expect(refs()).toEqual(["refs/heads/trunk"]);
  });
});

describe("the ref the files are sent on", () => {
  it("is gone once the branch has them", async () => {
    commit("Add it");
    await made().again();
    expect(refs()).toEqual(["refs/heads/12-add", "refs/heads/trunk"]);
  });

  it("is named when it can't be removed, and the commits stand", async () => {
    const old = commit("Add it");
    const { again, out } = made({}, (call) =>
      call === "remove" ? answer(403) : undefined,
    );

    const { tip } = await again();
    expect(host("rev-parse", "refs/heads/12-add")).toBe(tip);
    expect(out).toEqual([
      `Could not remove refs/lunamill/${old}: gh: No (HTTP 403)`,
    ]);
  });
});

describe("a text that names commits", () => {
  const old = "a8981f4ee5694eda6ef3d640d3a07d2feac8d85d";
  const now = "626a4c15c7c77c8c595f19a7f2abde421c03b86f";
  const ids = new Map([
    [old, now],
    ["b".repeat(40), "c".repeat(40)],
  ]);

  it.each([
    ["Fixed in a8981f4.", "Fixed in 626a4c1."],
    [`See /commit/${old}`, `See /commit/${now}`],
    ["a8981f is too short to be one", "a8981f is too short to be one"],
    ["5c162f5 is another's", "5c162f5 is another's"],
    ["a8981f5 only starts like it", "a8981f5 only starts like it"],
  ])("%s", (written, posted) => {
    expect(withNewIds(written, ids)).toBe(posted);
  });
});
