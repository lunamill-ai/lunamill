import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  cwdOf,
  fastForwardIn,
  gitIn,
  installBehind,
  main,
  mainCheckoutLine,
  repositoryState,
  shellWord,
  type Deps,
} from "../src/session-start.mts";
import { branchDeps, type Git } from "../src/lib/default-branch.mts";
import { builtOnce } from "./built-once.ts";

// Clones of an origin, each with three local branches beside the default
// one: one with two commits the default branch lacks, one squash-merged into
// it, and one with no commits of its own. The origin's default branch is
// main in one clone and develop in the other, which also has a local branch
// called main with a commit develop lacks. A third is a clone of acme/web
// whose remote is called upstream.
let root: string;
let clone: string;
let onDevelop: string;
let fromUpstream: string;

const CANNOT_TELL =
  "Could not tell the default branch. Run: git remote set-head origin --auto";

function cloned(name: string, base: string): string {
  const origin = join(root, `${name}.git`);
  const dir = join(root, name);
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@t", ...args],
      {
        cwd: dir,
        stdio: "pipe",
      },
    );
  execFileSync("git", ["init", "-q", "--bare", "-b", base, origin]);
  execFileSync("git", ["clone", "-q", origin, dir], { stdio: "pipe" });
  git("checkout", "-q", "-b", base);
  git("commit", "-q", "--allow-empty", "-m", "init");
  git("push", "-q", "origin", base);
  git("remote", "set-head", "origin", base);

  git("checkout", "-q", "-b", "unfinished");
  writeFileSync(join(dir, "a.txt"), "a\n");
  git("add", "a.txt");
  git("commit", "-q", "-m", "one");
  git("commit", "-q", "--allow-empty", "-m", "two");

  git("checkout", "-q", base);
  git("checkout", "-q", "-b", "squashed");
  writeFileSync(join(dir, "b.txt"), "b\n");
  git("add", "b.txt");
  git("commit", "-q", "-m", "b");
  git("checkout", "-q", base);
  git("merge", "-q", "--squash", "squashed");
  git("commit", "-q", "-m", "squash b");
  git("push", "-q", "origin", base);

  git("branch", "empty");
  if (base !== "main") {
    git("checkout", "-q", "-b", "main");
    writeFileSync(join(dir, "c.txt"), "c\n");
    git("add", "c.txt");
    git("commit", "-q", "-m", "on main");
    git("checkout", "-q", base);
  }
  return dir;
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "session-start-"));
  clone = cloned("clone", "main");
  onDevelop = cloned("on-develop", "develop");
  fromUpstream = cloned("from-upstream", "main");
  execFileSync("git", ["remote", "rename", "origin", "upstream"], {
    cwd: fromUpstream,
    stdio: "pipe",
  });
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const listed = (lines: string[]) => lines.filter((l) => l.startsWith("- "));

describe("lunamill session-start", () => {
  it("lists only the branches with work not on origin/main", () => {
    const lines = repositoryState(gitIn(clone), {
      remote: "origin",
      branch: "main",
    });
    const at = lines.indexOf("Local branches with work not on origin/main:");

    expect(at).toBeGreaterThan(0);
    expect(listed(lines.slice(at + 2))).toEqual([
      "- unfinished (2 commits not on origin/main)",
    ]);
    expect(lines.at(-1)).toBe(
      "Mention any of these to the user before starting work on another branch.",
    );
  });

  it("compares with the default branch, whatever it is called, and lists a branch called main like any other", () => {
    const lines = repositoryState(gitIn(onDevelop), {
      remote: "origin",
      branch: "develop",
    });

    expect(lines).toContain("Local branches with work not on origin/develop:");
    expect(listed(lines)).toEqual([
      "- main (1 commits not on origin/develop)",
      "- unfinished (2 commits not on origin/develop)",
    ]);
  });

  it("fetches from the default branch's remote and compares with it, whatever the remote is called", () => {
    const git = gitIn(fromUpstream);
    const ran: string[] = [];
    const lines = repositoryState(
      (args) => {
        ran.push(args.join(" "));
        return git(args);
      },
      { remote: "upstream", branch: "main" },
    );

    expect(ran[0]).toBe("fetch -q upstream main");
    expect(lines).toContain("Local branches with work not on upstream/main:");
    expect(listed(lines)).toEqual([
      "- unfinished (2 commits not on upstream/main)",
    ]);
  });

  it("prints the line it is given, and lists no branch, when the default branch cannot be told", () => {
    const lines = repositoryState(gitIn(clone), CANNOT_TELL);

    expect(lines.at(-1)).toBe(CANNOT_TELL);
    expect(listed(lines)).toEqual([]);
    expect(lines.join("\n")).not.toContain("Local branches with work");
  });

  it("opens with the checkout's state", () => {
    const lines = repositoryState(gitIn(clone), {
      remote: "origin",
      branch: "main",
    });

    expect(lines.slice(0, 3)).toEqual([
      "## Repository state at session start",
      "",
      "```",
    ]);
    expect(lines[3]).toMatch(/^## main/);
  });
});

describe("the session-start hook", () => {
  /** The hook, run in `dir` with no workflow event and a code host that
   * cannot be asked, and what it printed. `repository` is the settings'
   * `repository` line, which the remote at `address` is taken to be. */
  const hook = async (
    dir: string,
    stale: string | null = null,
    repository: string | null = null,
    address = "",
  ) => {
    const printed: string[] = [];
    const status = await main({
      dir,
      branch: {
        ...branchDeps(dir, {}),
        host: async () => {
          throw new Error("no code host");
        },
        repository: async () => repository,
        repositoryOf: async (a) => (a === address ? "acme/web" : null),
      },
      out: (text) => printed.push(text),
      tickets: async () => ({ code: 0, lines: [], config: false }),
      stale: async () => stale,
    });
    return { status, text: printed.join("\n") };
  };

  it("records the session before it prints, and prints the same when the record fails", async () => {
    const order: string[] = [];
    const printed: string[] = [];
    const run = (record: () => Promise<void>) =>
      main({
        dir: onDevelop,
        branch: {
          ...branchDeps(onDevelop, {}),
          host: async () => {
            throw new Error("no code host");
          },
          repository: async () => null,
          repositoryOf: async () => null,
        },
        out: (text) => {
          order.push("printed");
          printed.push(text);
        },
        tickets: async () => ({ code: 0, lines: [], config: false }),
        record,
      });

    expect(
      await run(async () => {
        order.push("recorded");
      }),
    ).toBe(0);
    expect(order[0]).toBe("recorded");
    const first = printed.join("\n");
    printed.length = 0;

    expect(
      await run(async () => {
        throw new Error("read-only state folder");
      }),
    ).toBe(0);
    expect(printed.join("\n")).toBe(first);
  });

  it("prints why the lock is stale, and the session starts", async () => {
    const message =
      ".lunamill/config.yaml changed since the last sync. Run: lunamill sync";
    const { status, text } = await hook(onDevelop, message);
    expect(status).toBe(0);
    expect(text).toContain(message);
    expect((await hook(onDevelop)).text).not.toContain("since the last sync");
  });

  it("reads the default branch from the checkout, and compares each branch with origin/develop where it is develop", async () => {
    const { status, text } = await hook(onDevelop);

    expect(status).toBe(0);
    expect(text).toContain("Local branches with work not on origin/develop:");
    expect(text).toContain("- unfinished (2 commits not on origin/develop)");
    expect(text).not.toContain("origin/main");
  });

  it("prints the fix, and compares no branch, where the default branch cannot be told", async () => {
    const dir = cloned("no-head", "main");
    execFileSync("git", ["remote", "set-head", "origin", "--delete"], {
      cwd: dir,
      stdio: "pipe",
    });

    const { status, text } = await hook(dir);

    expect(status).toBe(0);
    expect(text).toContain(CANNOT_TELL);
    expect(text).not.toContain("Local branches with work");
  });

  it("compares each branch with the default branch of the remote that is the settings' repository", async () => {
    const { status, text } = await hook(
      fromUpstream,
      null,
      "acme/web",
      join(root, "from-upstream.git"),
    );

    expect(status).toBe(0);
    expect(text).toContain("Local branches with work not on upstream/main:");
    expect(text).toContain("- unfinished (2 commits not on upstream/main)");
  });

  it("prints the line that names the repository, and compares no branch, where no remote is that repository's", async () => {
    const { status, text } = await hook(
      clone,
      null,
      "acme/site",
      join(root, "clone.git"),
    );

    expect(status).toBe(0);
    expect(text).toContain(
      "✗ repository: .lunamill/config.yaml says acme/site, and no remote here is acme/site. origin is acme/web. Add the remote, or change the line and run lunamill sync.",
    );
    expect(text).not.toContain("Local branches with work");
  });
});

// A main checkout, at a folder called `name`, of an origin whose main has
// one commit more, which adds package-lock.json and new.txt, and a worktree
// of it on fix-login. The main checkout is on main, with no changes, and
// has not fetched that commit.
type World = { main: string; worktree: string };
const g = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
const worldIn = (name: string) =>
  builtOnce("session-worktree-", (dir): World => {
    const origin = join(dir, "origin.git");
    const main = join(dir, name);
    const worktree = join(dir, "wt");
    const other = join(dir, "other");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin]);
    execFileSync("git", ["clone", "-q", origin, main], { stdio: "pipe" });
    g(main, "checkout", "-q", "-b", "main");
    writeFileSync(join(main, "README.md"), "hi\n");
    g(main, "add", "README.md");
    g(main, "commit", "-q", "-m", "init");
    g(main, "push", "-q", "-u", "origin", "main");
    g(main, "remote", "set-head", "origin", "main");
    g(main, "worktree", "add", "-q", "-b", "fix-login", worktree);
    execFileSync("git", ["clone", "-q", origin, other], { stdio: "pipe" });
    writeFileSync(join(other, "new.txt"), "new\n");
    writeFileSync(
      join(other, "package-lock.json"),
      JSON.stringify({
        lockfileVersion: 3,
        packages: { "node_modules/zod": { version: "4.6.7" } },
      }),
    );
    g(other, "add", ".");
    g(other, "commit", "-q", "-m", "newer skills");
    g(other, "push", "-q", "origin", "main");
    return { main, worktree };
  });
const world = worldIn("acme");
const spaced = worldIn("my code");
const quoted = worldIn("it's");

const NO_TICKETS = { code: 0, lines: [], config: false };
const NPM_CI =
  "Your installed dependencies are behind package-lock.json: run `npm ci`.";

/** The hook run in `dir`, with `cwd` as its input's, and what it printed. */
async function hookIn(
  dir: string,
  cwd: string | undefined,
  over: Partial<Deps> = {},
) {
  const printed: string[] = [];
  const status = await main({
    dir,
    cwd,
    branch: {
      ...branchDeps(dir, {}),
      host: async () => {
        throw new Error("no code host");
      },
      repository: async () => null,
      repositoryOf: async () => null,
    },
    out: (text) => printed.push(text),
    tickets: async () => NO_TICKETS,
    ...over,
  });
  return { status, printed, text: printed.join("\n") };
}

const head = (dir: string) => g(dir, "rev-parse", "HEAD");
const leftAs = (path: string, why: string) =>
  `? This session's skills come from the main checkout at ${path}, which is behind origin/main and was left as it is: ${why}.`;
const NEW_LINE = /skills come from the main checkout|Brought the main checkout/;

describe("the session-start hook in a worktree session", () => {
  it("fast-forwards a main checkout on main with no changes, says so after the state block, then the npm ci line its new lockfile needs", async () => {
    const w = world();

    const { status, printed } = await hookIn(w.main, w.worktree);

    expect(status).toBe(0);
    expect(head(w.main)).toBe(g(w.main, "rev-parse", "origin/main"));
    expect(printed[0]).toMatch(/^## Repository state at session start/);
    expect(printed.slice(1)).toEqual([
      `\n✓ Brought the main checkout at ${w.main} up to origin/main, so this session's skills are the newest.\n`,
      `\n${NPM_CI}\n`,
    ]);
  });

  it("shows the worktree's state, not the main checkout's", async () => {
    const w = world();

    const { printed } = await hookIn(w.main, w.worktree);

    expect(printed[0]!.split("\n")[3]).toBe("## fix-login");
  });

  it("changes nothing on another branch, and says how to switch and pull", async () => {
    const w = world();
    g(w.main, "switch", "-q", "-c", "feature-x");
    const before = head(w.main);

    const { text } = await hookIn(w.main, w.worktree);

    expect(head(w.main)).toBe(before);
    expect(text).toContain(
      `${leftAs(w.main, "it is on feature-x")}\n  To use the newest: git -C ${w.main} switch main && git -C ${w.main} pull --ff-only`,
    );
  });

  it("names a detached HEAD as the branch it is on", async () => {
    const w = world();
    g(w.main, "checkout", "-q", "--detach");

    const { text } = await hookIn(w.main, w.worktree);

    expect(text).toContain(leftAs(w.main, "it is on a detached HEAD"));
  });

  it("changes nothing with uncommitted changes to tracked files, and says to commit or stash them", async () => {
    const w = world();
    writeFileSync(join(w.main, "README.md"), "changed\n");
    const before = head(w.main);

    const { text } = await hookIn(w.main, w.worktree);

    expect(head(w.main)).toBe(before);
    expect(text).toContain(
      `${leftAs(w.main, "it has uncommitted changes")}\n  To use the newest, commit or stash them, then: git -C ${w.main} pull --ff-only`,
    );
  });

  it("changes nothing when its main has commits origin/main lacks, and says how to see them", async () => {
    const w = world();
    g(w.main, "commit", "-q", "--allow-empty", "-m", "mine");
    const before = head(w.main);

    const { text } = await hookIn(w.main, w.worktree);

    expect(head(w.main)).toBe(before);
    expect(text).toContain(
      `${leftAs(w.main, "its main has 1 commit origin/main lacks")}\n  To see them: git -C ${w.main} log origin/main..main`,
    );
  });

  it("counts more than one commit origin/main lacks in the plural", async () => {
    const w = world();
    g(w.main, "commit", "-q", "--allow-empty", "-m", "mine");
    g(w.main, "commit", "-q", "--allow-empty", "-m", "mine again");

    const { text } = await hookIn(w.main, w.worktree);

    expect(text).toContain("its main has 2 commits origin/main lacks.");
  });

  it("says git refused the fast-forward, with git's first line, and how to see why", async () => {
    const w = world();
    writeFileSync(join(w.main, "new.txt"), "in the way\n");
    const before = head(w.main);

    const { status, text } = await hookIn(w.main, w.worktree);

    expect(status).toBe(0);
    expect(head(w.main)).toBe(before);
    expect(text).toMatch(
      /\? This session's skills come from the main checkout at .*, which is behind origin\/main and was left as it is: git refused the fast-forward: error: .*untracked working tree files would be overwritten by merge.*\.\n {2}To see why: git -C \S+ merge --ff-only origin\/main/,
    );
  });

  it("prints one line, the first that holds: another branch before uncommitted changes", async () => {
    const w = world();
    g(w.main, "switch", "-q", "-c", "feature-x");
    writeFileSync(join(w.main, "README.md"), "changed\n");

    const { text } = await hookIn(w.main, w.worktree);

    expect(text).toContain(leftAs(w.main, "it is on feature-x"));
    expect(text.match(/skills come from the main checkout/g)).toHaveLength(1);
  });

  it("prints nothing new, and changes nothing, when the main checkout is not behind", async () => {
    const w = world();
    g(w.main, "pull", "-q", "--ff-only");
    const before = head(w.main);

    const { text } = await hookIn(w.main, w.worktree);

    expect(head(w.main)).toBe(before);
    expect(text).not.toMatch(NEW_LINE);
  });

  it("prints nothing new when the default branch cannot be told", async () => {
    const w = world();
    g(w.main, "remote", "set-head", "origin", "--delete");
    const before = head(w.main);

    const { text } = await hookIn(w.main, w.worktree);

    expect(head(w.main)).toBe(before);
    expect(text).not.toMatch(NEW_LINE);
  });

  describe("is no worktree session, and prints what it prints today", () => {
    it.each([
      ["with no cwd", (w: World) => [w.main, undefined]],
      [
        "with a cwd in a folder of the main checkout",
        (w: World) => {
          mkdirSync(join(w.main, "src"));
          return [w.main, join(w.main, "src")];
        },
      ],
      ["with a cwd in another repository", (w: World) => [w.main, clone]],
      ["with a cwd in no repository", (w: World) => [w.main, root]],
      ["run in a linked worktree", (w: World) => [w.worktree, w.main]],
    ] as const)("%s", async (_, where) => {
      const w = world();
      g(w.main, "fetch", "-q");
      const [dir, cwd] = where(w);
      const today = await hookIn(dir!, undefined);
      const before = head(w.main);

      const { text } = await hookIn(dir!, cwd);

      expect(head(w.main)).toBe(before);
      expect(text).toBe(today.text);
      expect(text).not.toMatch(NEW_LINE);
    });
  });

  describe("a git check that fails", () => {
    const failing =
      (git: Git, fails: string): Git =>
      (args) =>
        args.join(" ").startsWith(fails) ? { ok: false, out: "" } : git(args);

    it.each([
      "rev-list --count HEAD..",
      "branch --show-current",
      "status --porcelain",
      "rev-list --count origin/main..HEAD",
    ])("makes no line and no fast-forward when %s fails", (fails) => {
      const w = world();
      g(w.main, "fetch", "-q");
      let forwarded = false;

      expect(
        mainCheckoutLine(
          failing(gitIn(w.main), fails),
          () => {
            forwarded = true;
            return { ok: true, error: "" };
          },
          { remote: "origin", branch: "main" },
          w.main,
        ),
      ).toBeNull();
      expect(forwarded).toBe(false);
    });

    it("leaves the rest of the hook's output and its exit as they are", async () => {
      const w = world();
      const before = head(w.main);
      const tickets = {
        code: 3,
        lines: ["## Work in progress"],
        config: false,
      };

      const { status, printed } = await hookIn(w.main, w.worktree, {
        git: (dir) =>
          dir === w.main
            ? failing(gitIn(dir), "status --porcelain")
            : gitIn(dir),
        tickets: async () => tickets,
      });

      expect(status).toBe(3);
      expect(head(w.main)).toBe(before);
      expect(printed[0]!.split("\n")[3]).toBe("## fix-login");
      expect(printed.slice(1)).toEqual(["## Work in progress"]);
    });
  });

  describe("the command it gives", () => {
    it.each([
      ["a space", spaced],
      ["a single quote", quoted],
    ])(
      "works when pasted, for a main checkout at a path with %s",
      async (_, made) => {
        const w = made();
        g(w.main, "switch", "-q", "-c", "feature-x");

        const { text } = await hookIn(w.main, w.worktree);

        expect(text).toContain(leftAs(w.main, "it is on feature-x"));
        const command = /To use the newest: (.*)/.exec(text)![1]!;
        expect(command).toContain(`git -C ${shellWord(w.main)} switch main`);
        execFileSync("sh", ["-c", command], { stdio: "pipe" });
        expect(g(w.main, "branch", "--show-current")).toBe("main");
        expect(head(w.main)).toBe(g(w.main, "rev-parse", "origin/main"));
      },
    );

    it("writes a word with no special character as it is", () => {
      expect(shellWord("/home/you/acme")).toBe("/home/you/acme");
      expect(shellWord("origin/main..main")).toBe("origin/main..main");
    });

    it("quotes a word with a shell character, and a single quote in it", () => {
      expect(shellWord("feat/$x")).toBe("'feat/$x'");
      expect(shellWord("it's")).toBe("'it'\\''s'");
    });
  });

  it("works out the lock's line and the tickets' state before it fast-forwards, then prints the state block, its line, the npm ci line, and the tickets", async () => {
    const w = world();
    const ran: string[] = [];

    const { status, printed } = await hookIn(w.main, w.worktree, {
      stale: async () => {
        ran.push("stale");
        return null;
      },
      tickets: async () => {
        ran.push("tickets");
        return {
          code: 5,
          lines: ["## Work in progress", "", "#12"],
          config: false,
        };
      },
      fastForward: (dir, ref) => {
        ran.push("fast-forward");
        return fastForwardIn(dir, ref);
      },
    });

    expect(ran).toEqual(["stale", "tickets", "fast-forward"]);
    expect(status).toBe(5);
    expect(printed[0]).toMatch(/^## Repository state at session start/);
    expect(printed.slice(1)).toEqual([
      expect.stringMatching(/^\n✓ Brought the main checkout/),
      `\n${NPM_CI}\n`,
      "## Work in progress",
      "",
      "#12",
    ]);
  });

  describe("the config's lines after a fast-forward", () => {
    const STALE =
      ".lunamill/config.yaml changed since the last sync. Run: lunamill sync";
    const CONFIG = ".lunamill/config.lock can't be read. Run: lunamill sync";
    const over = (config: boolean): Partial<Deps> => ({
      stale: async () => STALE,
      tickets: async () => ({ code: 0, lines: [CONFIG], config }),
    });

    it("prints neither the stale lock's line nor the config's in place of the tickets", async () => {
      const w = world();

      const { text } = await hookIn(w.main, w.worktree, over(true));

      expect(text).toContain("✓ Brought the main checkout");
      expect(text).not.toContain(STALE);
      expect(text).not.toContain(CONFIG);
    });

    it("prints the tickets' own lines", async () => {
      const w = world();

      const { text } = await hookIn(w.main, w.worktree, over(false));

      expect(text).toContain("✓ Brought the main checkout");
      expect(text).not.toContain(STALE);
      expect(text).toContain(CONFIG);
    });

    it.each([
      ["not behind", (w: World) => g(w.main, "pull", "-q", "--ff-only")],
      [
        "left on another branch",
        (w: World) => g(w.main, "switch", "-q", "-c", "feature-x"),
      ],
    ])("prints both when the main checkout is %s", async (_, make) => {
      const w = world();
      make(w);

      const { text } = await hookIn(w.main, w.worktree, over(true));

      expect(text).toContain(STALE);
      expect(text).toContain(CONFIG);
    });
  });
});

describe("the docs of a worktree session", () => {
  const page = () => readFileSync("docs/integrations/claude-code.md", "utf8");
  /** A main checkout at /home/you/acme one commit behind origin/main,
   * whose `git status --porcelain` prints `changes`. */
  const behind =
    (changes: string): Git =>
    (args) => {
      const asked = args.join(" ");
      if (asked === "rev-list --count HEAD..origin/main")
        return { ok: true, out: "1\n" };
      if (asked === "branch --show-current") return { ok: true, out: "main\n" };
      if (asked.startsWith("status --porcelain"))
        return { ok: true, out: changes };
      if (asked === "rev-list --count origin/main..HEAD")
        return { ok: true, out: "0\n" };
      return { ok: false, out: "" };
    };
  const linesOf = (changes: string) =>
    mainCheckoutLine(
      behind(changes),
      () => ({ ok: true, error: "" }),
      { remote: "origin", branch: "main" },
      "/home/you/acme",
    )!.lines.join("\n");

  it("shows the lines the hook prints, in a section the session-start bullet links", () => {
    expect(page()).toContain(`\`\`\`text\n${linesOf("")}\n\`\`\``);
    expect(page()).toContain(
      `\`\`\`text\n${linesOf(" M README.md\n")}\n\`\`\``,
    );
    expect(page()).toContain("### A session in a worktree");
    expect(page()).toMatch(
      /- \*\*When a session starts:\*\* shows unfinished branches[^]*?\(\[A session in a worktree\]\(#a-session-in-a-worktree\)\)\./,
    );
  });

  it("describes lunamill session-start in the internal commands' table", () => {
    expect(readFileSync("docs/reference/cli-internal.md", "utf8")).toMatch(
      /\| `lunamill session-start` +\| A hook that shows unfinished branches and each ticket's state, and brings a worktree session's main checkout up to date +\|/,
    );
  });
});

describe("cwdOf", () => {
  it("reads the input's cwd, and nothing from input that has none", () => {
    expect(cwdOf(JSON.stringify({ cwd: "/home/you/wt" }))).toBe("/home/you/wt");
    expect(cwdOf(JSON.stringify({ session_id: "s1" }))).toBeUndefined();
    expect(cwdOf(JSON.stringify({ cwd: 3 }))).toBeUndefined();
    expect(cwdOf("not json")).toBeUndefined();
  });
});

describe("installBehind", () => {
  const lock = (packages: Record<string, unknown>) =>
    JSON.stringify({ lockfileVersion: 3, packages });
  const project = (files: { lock?: string; installed?: string }) => {
    const dir = mkdtempSync(join(root, "install-"));
    if (files.lock !== undefined)
      writeFileSync(join(dir, "package-lock.json"), files.lock);
    if (files.installed !== undefined) {
      mkdirSync(join(dir, "node_modules"));
      writeFileSync(
        join(dir, "node_modules", ".package-lock.json"),
        files.installed,
      );
    }
    return dir;
  };
  const factory = {
    "node_modules/factory": { resolved: "packages/factory", link: true },
  };
  const zod = (version: string) => ({ "node_modules/zod": { version } });

  it("says nothing when the install matches the lockfile", () => {
    const l = lock({ ...zod("4.6.7"), ...factory });
    expect(installBehind(project({ lock: l, installed: l }))).toBeNull();
  });

  it("names npm ci when node_modules has no record of an install", () => {
    const dir = project({ lock: lock(zod("4.6.7")) });
    expect(installBehind(dir)).toMatch(/npm ci/);
  });

  it("names npm ci when a package the lockfile lists is missing from the install", () => {
    const dir = project({
      lock: lock({ ...zod("4.6.7"), ...factory }),
      installed: lock(zod("4.6.7")),
    });
    expect(installBehind(dir)).toMatch(/npm ci/);
  });

  it("names npm ci when an installed version differs", () => {
    const dir = project({
      lock: lock(zod("4.6.7")),
      installed: lock(zod("4.5.0")),
    });
    expect(installBehind(dir)).toMatch(/npm ci/);
  });

  it("ignores optional packages the platform did not install", () => {
    const dir = project({
      lock: lock({
        ...zod("4.6.7"),
        "node_modules/fsevents": { version: "2", optional: true },
      }),
      installed: lock(zod("4.6.7")),
    });
    expect(installBehind(dir)).toBeNull();
  });

  it("says nothing without a lockfile", () => {
    expect(installBehind(project({}))).toBeNull();
  });
});

describe("lunamill session-start, run as the hook runs it", () => {
  const LAUNCHER = join(import.meta.dirname, "..", "bin", "lunamill.js");
  let box = "";
  afterEach(() => rmSync(box, { recursive: true, force: true }));

  it("makes the session's record from the hook's input, with telemetry off too", () => {
    box = mkdtempSync(join(tmpdir(), "session-start-"));
    execFileSync("git", ["init", "-q"], { cwd: box });
    const spool = join(box, "spool");
    const r = spawnSync("node", [LAUNCHER, "session-start"], {
      cwd: box,
      encoding: "utf8",
      input: JSON.stringify({
        session_id: "s1",
        transcript_path: "/p/s1.jsonl",
      }),
      env: {
        PATH: process.env.PATH,
        HOME: box,
        XDG_CONFIG_HOME: join(box, "config"),
        XDG_STATE_HOME: join(box, "state"),
        XDG_CACHE_HOME: join(box, "cache"),
        LUNAMILL_TELEMETRY: "0",
        LUNAMILL_TELEMETRY_SPOOL: spool,
      },
    });

    expect(r.status).toBe(0);
    expect(
      JSON.parse(readFileSync(join(spool, "sessions", "s1.json"), "utf8")),
    ).toMatchObject({
      session: "s1",
      transcript: "/p/s1.jsonl",
      firstSeen: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
      taken: [],
    });
  });

  it("still says to run npm ci in a checkout with no dependencies installed", () => {
    // A copy of Lunamill's own checkout before `npm ci`, so `yaml`, which
    // making the record reads, cannot be found.
    box = mkdtempSync(join(tmpdir(), "session-start-"));
    const root = join(import.meta.dirname, "..");
    for (const part of ["bin", "src", "package.json", "package-lock.json"])
      cpSync(join(root, part), join(box, part), { recursive: true });
    execFileSync("git", ["init", "-q"], { cwd: box });
    const r = spawnSync(
      "node",
      [join(box, "bin", "lunamill.js"), "session-start"],
      {
        cwd: box,
        encoding: "utf8",
        input: JSON.stringify({ session_id: "s1" }),
        env: {
          PATH: process.env.PATH,
          HOME: box,
          CLAUDE_PROJECT_DIR: box,
          XDG_CONFIG_HOME: join(box, "config"),
          XDG_STATE_HOME: join(box, "state"),
          XDG_CACHE_HOME: join(box, "cache"),
          LUNAMILL_TELEMETRY: "0",
          LUNAMILL_TELEMETRY_SPOOL: join(box, "spool"),
        },
      },
    );

    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(
      "Your installed dependencies are behind package-lock.json: run `npm ci`.",
    );
  });
});
