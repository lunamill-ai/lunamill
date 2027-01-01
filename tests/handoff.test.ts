import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  truncateSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openCodeHost } from "../src/code-host/index.mts";
import {
  handed,
  HANDOFF,
  handoffIn,
  intercept,
  type RunFile,
} from "../src/handoff/index.mts";
import { readRequests } from "../src/handoff/requests.mts";
import { main as prMain } from "../src/pr.mts";
import { fakeSettings } from "./fake-gh";
import { memoryCodeHost } from "./memory-code-host";
import { memoryRunner } from "./memory-runner";
import { memoryTickets } from "./memory-tickets";
import { lunamill } from "./in-process.ts";

const RUN: RunFile = {
  version: 1,
  kind: "answer",
  repository: "acme/widgets",
  remote: "https://github.com/acme/widgets.git",
  defaultBranch: "trunk",
  base: "a".repeat(40),
  branch: "12-add-a-thing",
  ticket: "12",
  ref: "#12",
  pull: 31,
  round: 1,
  claim: null,
  committer: { name: "factory[bot]", email: "1+factory[bot]@example.com" },
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "handoff-"));
  mkdirSync(join(dir, "in"));
  mkdirSync(join(dir, "out"));
  writeFileSync(join(dir, "in/run.json"), JSON.stringify(RUN));
  writeFileSync(join(dir, "in/snapshot.json"), "[]");
});
afterEach(() => {
  vi.restoreAllMocks();
  delete process.env[HANDOFF];
  rmSync(dir, { recursive: true, force: true });
});

/** A `lunamill` command as a session in the cloud runs it, on a machine
 * whose GitHub CLI is not found. */
const factory = (...args: string[]) =>
  lunamill(args, {
    cwd: dir,
    env: { [HANDOFF]: dir, PATH: "/usr/bin:/bin", HOME: dir },
  });

/** The folder, for a build that has opened no pull request. */
const build = () => {
  const run = { ...RUN, kind: "build", pull: null };
  writeFileSync(join(dir, "in/run.json"), JSON.stringify(run));
  return dir;
};

const asked = () =>
  readRequests(readFileSync(join(dir, "out/request.json"), "utf8"));

describe("a Lunamill command in a session in the cloud", () => {
  it("is asked for when it would write, with its file's text", async () => {
    writeFileSync(join(dir, "r.md"), "Fixed.");
    const first = await factory(
      "pr",
      "reply",
      "31",
      "901",
      "--body-file",
      "r.md",
    );
    await factory("pr", "resolve", "31", "901");

    expect(first.stdout).toBe("Asked: lunamill pr reply 31\n");
    expect(asked()).toEqual([
      {
        argv: ["pr", "reply", "31", "901", "--body-file", "r.md"],
        files: { "r.md": "Fixed." },
      },
      { argv: ["pr", "resolve", "31", "901"], files: {} },
    ]);
  });

  it("is told at once when it can't be asked for, so it can ask again", async () => {
    const wrong = await factory("pr", "resolve", "31", "901", "902");
    expect(wrong.status).toBe(1);
    expect(wrong.stdout).toBe(
      "✗ Can't ask for this. lunamill pr resolve 31: it takes fewer words\n",
    );
    expect(
      (await factory("ticket", "label", "12", "--add", "spec")).status,
    ).toBe(1);
    expect(() => asked()).toThrow();
  });

  it("can't leave its open pull request a draft for its owner", async () => {
    const wrong = await factory("pr", "draft", "31");
    expect(wrong.status).toBe(1);
    expect(wrong.stdout).toBe(
      "✗ Can't ask for this. lunamill pr draft 31: a session can't ask for this\n",
    );
    expect(() => asked()).toThrow();
  });

  it("is told at once when a comment's text would be refused", async () => {
    writeFileSync(join(dir, "r.md"), "It needs a <slug> here.");
    const wrong = await factory("pr", "comment", "31", "--body-file", "r.md");
    expect(wrong.status).toBe(1);
    expect(wrong.stdout).toContain("✗ Can't ask for this. ");
    expect(wrong.stdout).toContain("<slug>");
    expect(() => asked()).toThrow();
  });

  it("is told at once when its pull request would close another ticket", () => {
    const out: string[] = [];
    const code = intercept(
      ["pr", "open", "--title", "Fix it", "--body-file", "b.md"],
      handoffIn({ [HANDOFF]: build() })!,
      (line) => out.push(line),
      () => "Fixes #13",
      (text) => (text.includes("#13") ? "links #13" : undefined),
    );
    expect(code).toBe(1);
    expect(out).toEqual([
      "✗ Can't ask for this. lunamill pr open: it links #13",
    ]);
  });

  it("is told at once when a ticket body's Repositories section can't be read", () => {
    const out: string[] = [];
    const code = intercept(
      ["ticket", "edit", "12", "--body-file", "b.md"],
      handoffIn({ [HANDOFF]: build() })!,
      (line) => out.push(line),
      () => "Text.\n\n## Repositories\n\n- acme web\n",
    );
    expect(code).toBe(1);
    expect(out).toEqual([
      `✗ Can't ask for this. b.md's Repositories section: can't read "- acme web". ## Repositories holds the list of repositories a ticket builds in, one "- owner/name" line each: give that section another heading.`,
    ]);
  });

  it("is told at once when its follow-up would link a ticket, or has a bare tag", () => {
    const out: string[] = [];
    const ask = (title: string, text: string) =>
      intercept(
        ["follow-up", title, text],
        handoffIn({ [HANDOFF]: build() })!,
        (line) => out.push(line),
        () => "",
        (text) => (text.includes("#13") ? "links #13" : undefined),
      );
    expect(ask("A title.", "Fixes #13.")).toBe(1);
    expect(ask("A <slug>.", "Text.")).toBe(1);
    expect(ask("A title.", "Text.")).toBe(0);
    expect(out[0]).toBe(
      "✗ Can't ask for this. lunamill follow-up: it links #13",
    );
    expect(out[1]).toContain("<slug>");
    expect(asked()).toEqual([
      { argv: ["follow-up", "A title.", "Text."], files: {} },
    ]);
  });

  it("names a correction's ticket and never its words, and never tells the session to stop", () => {
    const out: string[] = [];
    const ask = (...argv: string[]) =>
      intercept(
        ["corrections", "add", ...argv],
        handoffIn({ [HANDOFF]: build() })!,
        (line) => out.push(line),
      );
    expect(ask("12", "I left out the empty state.")).toBe(0);
    expect(ask("--same-as", "1", "I left out the error.")).toBe(0);
    expect(ask("12", "--same-as", "1", "I left out the title.")).toBe(0);
    expect(ask("13", "I left out the empty state.")).toBe(1);
    expect(out).toEqual([
      "Asked: lunamill corrections add 12",
      "Asked: lunamill corrections add",
      "Asked: lunamill corrections add 12",
      "✗ Can't ask for this. lunamill corrections add 13: 13 is not this run's",
    ]);
  });

  it("refuses a correction with no words, as the command does", () => {
    const out: string[] = [];
    const ask = (...argv: string[]) =>
      intercept(
        ["corrections", "add", ...argv],
        handoffIn({ [HANDOFF]: build() })!,
        (line) => out.push(line),
      );
    expect(ask("")).toBe(2);
    expect(ask("12")).toBe(2);
    expect(ask("12", " ")).toBe(2);
    expect(out).toEqual([
      '✗ Say what was wrong: lunamill corrections add N "WHAT"',
      '✗ Say what was wrong: lunamill corrections add 12 "WHAT"',
      '✗ Say what was wrong: lunamill corrections add 12 "WHAT"',
    ]);
    expect(() => asked()).toThrow();
  });

  it.each([
    ["ticket", "cost", "12"],
    ["pr", "cost", "31"],
    ["pr", "ready", "31"],
  ])(
    "is not kept for what Publish does itself, as factory %s %s",
    async (...args) => {
      expect((await factory(...args)).status).toBe(0);
      expect(() => asked()).toThrow();
    },
  );

  it("finds its ticket claimed", async () => {
    expect((await factory("ticket", "claim", "12")).stdout).toBe("claimed\n");
    expect((await factory("ticket", "still-live", "12")).stdout).toBe("live\n");
  });

  it("does not find another ticket claimed", async () => {
    const r = await factory("ticket", "claim", "13");
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("This run is for ticket 12, not 13.");
  });

  it.each([
    ["pr", "state", "31", "--wait"],
    ["pr", "wait-checks", "31"],
    ["pr", "watch", "31"],
  ])("ends the run in place of waiting, as factory %s %s", async (...args) => {
    const r = await factory(...args);
    expect(r.stdout).toBe(
      "This run ends here. The next one starts when CI and the review have finished.\n",
    );
    expect(r.status).toBe(0);
  });
});

describe("lunamill pr push and pull", () => {
  const git = (cwd: string, ...args: string[]) =>
    execFileSync(
      "git",
      ["-c", `user.name=${who.name}`, "-c", `user.email=${who.email}`, ...args],
      { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  let who = RUN.committer;
  let work: string;
  /** A repository on a branch, one commit past `base`. */
  beforeEach(() => {
    work = join(dir, "work");
    git(dir, "init", "-q", "-b", "trunk", work);
    who = RUN.committer;
    git(work, "commit", "-q", "--allow-empty", "-m", "first");
    const base = git(work, "rev-parse", "HEAD");
    git(work, "update-ref", "refs/remotes/origin/trunk", base);
    writeFileSync(join(dir, "in/run.json"), JSON.stringify({ ...RUN, base }));
    git(work, "switch", "-q", "-c", "12-add-a-thing");
  });
  const commit = (message = "work") =>
    git(work, "commit", "-q", "--allow-empty", "-m", message);
  const asked = async (
    step: string,
    env: Record<string, string>,
    ran: string[][] = [],
    after: (args: string[]) => void = () => {},
  ) => {
    const out: string[] = [];
    const code = await prMain([step], {
      repository: "acme/widgets",
      codeHost: memoryCodeHost([], { defaultBranch: "trunk" }).codeHost,
      runner: memoryRunner().runner,
      sleep: async () => {},
      out: (line) => out.push(line),
      readFile: () => "",
      git(args) {
        ran.push(args);
        if (["push", "pull"].includes(args[0])) return "";
        const said = git(work, ...args);
        after(args);
        return said;
      },
      settings: fakeSettings,
      startSync: async () => {},
      remote: async () => "upstream",
      tickets: async () => ({ tickets: memoryTickets([]).tickets, own: true }),
      env,
    });
    return { code, out, ran };
  };

  it("hands a session's commits over, and pushes nothing", async () => {
    commit();
    const r = await asked("push", { [HANDOFF]: dir });
    expect(r.out).toEqual(["Handed over 1 commit on 12-add-a-thing."]);
    expect(r.ran.some(([c]) => c === "push")).toBe(false);
    const heads = git(
      work,
      "bundle",
      "list-heads",
      join(dir, "out/build.bundle"),
    );
    expect(heads).toBe(`${git(work, "rev-parse", "HEAD")} HEAD`);
  });

  it("hands nothing over with a commit that closes another ticket", async () => {
    commit("Fixes #13");
    const r = await asked("push", { [HANDOFF]: dir });
    expect(r.code).not.toBe(0);
    expect(existsSync(join(dir, "out/build.bundle"))).toBe(false);
  });

  it("hands nothing over in another's name", async () => {
    who = { name: "The Owner", email: "owner@example.com" };
    commit();
    expect((await asked("push", { [HANDOFF]: dir })).code).not.toBe(0);
    expect(existsSync(join(dir, "out/build.bundle"))).toBe(false);
  });

  it("hands nothing over when it is more than 20 MB", async () => {
    commit();
    const bundle = join(dir, "out/build.bundle");
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    // Git would take seconds to pack that much, so the bundle is stretched.
    const r = await asked("push", { [HANDOFF]: dir }, [], ([step]) => {
      if (step === "bundle") truncateSync(bundle, 20_000_001);
    });
    expect(r.code).not.toBe(0);
    expect(said.mock.calls.join()).toContain("larger than 20 MB");
    expect(existsSync(bundle)).toBe(false);
  });

  it("is told at once when a pull request's text would close another ticket once its comments are out", () => {
    const out: string[] = [];
    const code = intercept(
      ["pr", "open", "--title", "Fix it", "--body-file", "b.md"],
      handoffIn({ [HANDOFF]: build() })!,
      (line) => out.push(line),
      () => "Closes <!-- x -->#13",
      (text) => (/Closes +#13/.test(text) ? "links #13" : undefined),
    );
    expect(code).toBe(1);
  });

  it("leaves out what was merged in from the default branch", async () => {
    commit();
    git(work, "switch", "-q", "trunk");
    writeFileSync(join(work, "big.txt"), randomBytes(200_000));
    git(work, "add", "-A");
    git(work, "commit", "-q", "-m", "a big file");
    git(work, "update-ref", "refs/remotes/origin/trunk", "trunk");
    git(work, "switch", "-q", "12-add-a-thing");
    git(work, "merge", "-q", "--no-edit", "trunk");

    const r = await asked("push", { [HANDOFF]: dir });

    expect(r.out).toEqual(["Handed over 2 commits on 12-add-a-thing."]);
    expect(statSync(join(dir, "out/build.bundle")).size).toBeLessThan(10_000);
  });

  it("fails a session that committed nothing", async () => {
    expect((await asked("push", { [HANDOFF]: dir })).code).not.toBe(0);
  });

  it("pushes the branch to the repository's remote anywhere else", async () => {
    commit();
    const r = await asked("push", {});
    expect(r.ran.at(-1)).toEqual([
      "push",
      "-q",
      "-u",
      "upstream",
      "12-add-a-thing",
    ]);
  });

  it("never pushes the default branch", async () => {
    git(work, "switch", "-q", "trunk");
    const r = await asked("push", {});
    expect(r.code).not.toBe(0);
    expect(r.ran.some(([c]) => c === "push")).toBe(false);
  });

  it("pulls only where there is a remote to pull from", async () => {
    expect(
      (await asked("pull", { [HANDOFF]: dir })).ran.some(([c]) => c === "pull"),
    ).toBe(false);
    expect((await asked("pull", {})).ran.at(-1)).toEqual([
      "pull",
      "-q",
      "--no-rebase",
      "upstream",
      "12-add-a-thing",
    ]);
  });
});

describe("an adapter in a session in the cloud", () => {
  it("shows its ticket as the session last asked for it to be", async () => {
    writeFileSync(
      join(dir, "in/snapshot.json"),
      JSON.stringify([
        {
          on: "tickets",
          call: "read",
          args: ["12"],
          value: { key: "12", title: "A thing", body: "- [ ] a\n- [ ] b" },
        },
      ]),
    );
    const edit = async (text: string) => {
      writeFileSync(join(dir, "b.md"), text);
      await factory("ticket", "edit", "12", "--body-file", "b.md");
    };
    await edit("- [x] a\n- [ ] b");
    await edit("- [x] a\n- [x] b");

    const tickets = handed("tickets", memoryTickets([]).tickets, {
      [HANDOFF]: dir,
    });
    expect(await tickets.read("12")).toMatchObject({
      title: "A thing",
      body: "- [x] a\n- [x] b",
    });
  });

  it("answers only what was handed over", async () => {
    writeFileSync(
      join(dir, "in/snapshot.json"),
      JSON.stringify([
        { on: "codeHost", call: "forBranch", args: ["b"], value: 31 },
      ]),
    );
    process.env[HANDOFF] = dir;
    const reached = () => {
      throw new Error("the code host was reached");
    };
    const host = openCodeHost("acme/widgets", "github", reached);

    expect(await host.forBranch("b")).toBe(31);
    await expect(host.get(40)).rejects.toThrow(
      "✗ The code host's get of 40 was not handed to this run. Go on without it, or stop with: lunamill ticket stop 12 \"needs the code host's get of 40\"",
    );
  });
});
