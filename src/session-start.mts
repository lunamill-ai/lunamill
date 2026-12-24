// The SessionStart hook, run as `lunamill session-start`. Its output opens
// the session's context, so work left on another branch is visible before
// anything new starts: the checkout's state, the local branches with work
// not on the default branch, then each ticket's state. In a session the
// desktop app starts in a worktree, whose skills come from the main
// checkout, it brings the main checkout up to the default branch when that
// loses nothing, and otherwise says why not.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  branchDeps,
  gitIn,
  needDefaultBranch,
  repositoryRemote,
  type Deps as BranchDeps,
  type Git,
} from "./lib/default-branch.mts";
import * as say from "./lib/output.mts";

export { gitIn };

/** The default branch, and the remote of the repository it is read from. */
export type Base = { remote: string; branch: string };

/** Each local branch but the default one with work REMOTE/BRANCH lacks, as
 * "NAME (N commits not on REMOTE/BRANCH)". Pull requests are
 * squash-merged, so a merged branch still has commits the default branch
 * lacks: it counts as merged when merging it into the default branch would
 * change nothing. */
export function unmergedBranches(git: Git, { remote, branch }: Base): string[] {
  const base = `${remote}/${branch}`;
  const baseTree = git(["rev-parse", `${base}^{tree}`]).out.trim();
  const branches = git([
    "for-each-ref",
    "--format=%(refname:short)",
    "refs/heads",
  ])
    .out.split("\n")
    .filter((b) => b && b !== branch);
  const found: string[] = [];
  for (const b of branches) {
    const merged = git(["merge-tree", "--write-tree", base, b]);
    if (merged.ok && merged.out.split("\n")[0] === baseTree) continue;
    const count = Number(
      git(["rev-list", "--count", `${base}..${b}`]).out.trim() || 0,
    );
    if (count > 0) found.push(`${b} (${count} commits not on ${base})`);
  }
  return found;
}

/** What the hook prints before the tickets' state. `base` is the default
 * branch, or the line that says why it could not be told: then no branch
 * is compared with anything, and that line stands in for the list. */
export function repositoryState(git: Git, base: Base | string): string[] {
  if (typeof base !== "string") git(["fetch", "-q", base.remote, base.branch]);
  const lines = [
    "## Repository state at session start",
    "",
    "```",
    git(["status", "-sb"]).out.trimEnd(),
    "```",
    "",
  ];
  if (typeof base === "string") return [...lines, base];
  const unmerged = unmergedBranches(git, base);
  if (unmerged.length) {
    lines.push(
      `Local branches with work not on ${base.remote}/${base.branch}:`,
      "",
      ...unmerged.map((b) => `- ${b}`),
      "",
      "Mention any of these to the user before starting work on another branch.",
    );
  }
  return lines;
}

type Locked = Record<
  string,
  { version?: string; optional?: boolean; link?: boolean }
>;

const readPackages = (file: string): Locked | null => {
  try {
    return JSON.parse(readFileSync(file, "utf8")).packages ?? null;
  } catch {
    return null;
  }
};

/** A line telling the person to run `npm ci` when `node_modules` is older
 * than `package-lock.json`, or null when it is current or there is no
 * lockfile. Without it, a command installed since the lockfile last changed,
 * such as `lunamill` once it became a workspace package, is missing and the
 * shell's "Permission denied" says nothing of why. */
export function installBehind(dir: string): string | null {
  const wanted = readPackages(join(dir, "package-lock.json"));
  if (!wanted) return null;
  const line =
    "Your installed dependencies are behind package-lock.json: run `npm ci`.";
  const installed = readPackages(
    join(dir, "node_modules", ".package-lock.json"),
  );
  if (!installed) return line;
  for (const [name, entry] of Object.entries(wanted)) {
    if (name === "" || entry.optional) continue;
    const have = installed[name];
    if (!have) return line;
    if (entry.version !== undefined && have.version !== entry.version)
      return line;
  }
  return null;
}

/** A word of a shell command as a POSIX shell reads it back: as it is when
 * it holds only letters, digits, and `/ . _ - + : @ % ,`, and otherwise in
 * single quotes. */
export function shellWord(text: string): string {
  return /^[A-Za-z0-9/._\-+:@%,]+$/.test(text)
    ? text
    : `'${text.replaceAll("'", "'\\''")}'`;
}

/** Fast-forwards the checkout at `dir` to `ref`, keeping what git says when
 * it refuses. */
export type FastForward = (
  dir: string,
  ref: string,
) => { ok: boolean; error: string };

export const fastForwardIn: FastForward = (dir, ref) => {
  const r = spawnSync("git", ["merge", "--ff-only", "-q", ref], {
    cwd: dir,
    encoding: "utf8",
    stdio: ["ignore", "ignore", "pipe"],
  });
  return { ok: r.status === 0, error: r.stderr ?? String(r.error ?? "") };
};

/** The worktree a session works in, when the hook runs in the repository's
 * main checkout and `cwd` is in another working tree of it, with the main
 * checkout's top folder; otherwise null, also when git cannot tell. */
export function worktreeSession(
  git: (dir: string) => Git,
  dir: string,
  cwd: string | undefined,
): { main: string; worktree: string } | null {
  if (!cwd) return null;
  const ask = (at: string, args: string[]) => {
    const r = git(at)(["rev-parse", ...args]);
    return r.ok ? r.out.trim() || null : null;
  };
  const main = ask(dir, ["--show-toplevel"]);
  const worktree = ask(cwd, ["--show-toplevel"]);
  if (!main || !worktree || main === worktree) return null;
  const common = ask(dir, ["--path-format=absolute", "--git-common-dir"]);
  if (!common) return null;
  if (ask(cwd, ["--path-format=absolute", "--git-common-dir"]) !== common)
    return null;
  // The folder the hook runs in is the main checkout, not a linked worktree.
  if (ask(dir, ["--path-format=absolute", "--git-dir"]) !== common) return null;
  return { main, worktree };
}

/** The lines that say what became of the main checkout at `path` of a
 * worktree session, and whether it was fast-forwarded, or null when it is
 * not behind the default branch or a check fails. `git` runs there. */
export function mainCheckoutLine(
  git: Git,
  fastForward: FastForward,
  base: Base,
  path: string,
): { lines: string[]; forwarded: boolean } | null {
  const ref = `${base.remote}/${base.branch}`;
  const count = (range: string): number | null => {
    const r = git(["rev-list", "--count", range]);
    const n = Number(r.out.trim());
    return r.ok && r.out.trim() !== "" && Number.isInteger(n) ? n : null;
  };
  const behind = count(`HEAD..${ref}`);
  if (behind === null || behind === 0) return null;
  const left = (why: string, next: string) => ({
    lines: [
      `? This session's skills come from the main checkout at ${path}, which is behind ${ref} and was left as it is: ${why}.`,
      `  ${next}`,
    ],
    forwarded: false,
  });
  const at = `git -C ${shellWord(path)}`;
  const current = git(["branch", "--show-current"]);
  if (!current.ok) return null;
  const on = current.out.trim();
  if (on !== base.branch)
    return left(
      `it is on ${on || "a detached HEAD"}`,
      `To use the newest: ${at} switch ${shellWord(base.branch)} && ${at} pull --ff-only`,
    );
  const changes = git(["status", "--porcelain", "--untracked-files=no"]);
  if (!changes.ok) return null;
  if (changes.out.trim())
    return left(
      "it has uncommitted changes",
      `To use the newest, commit or stash them, then: ${at} pull --ff-only`,
    );
  const ahead = count(`${ref}..HEAD`);
  if (ahead === null) return null;
  if (ahead > 0)
    return left(
      `its ${base.branch} has ${ahead} ${ahead === 1 ? "commit" : "commits"} ${ref} lacks`,
      `To see them: ${at} log ${shellWord(`${ref}..${base.branch}`)}`,
    );
  const merged = fastForward(path, ref);
  if (!merged.ok) {
    const reason = (merged.error.trim().split("\n")[0] ?? "")
      .trim()
      .replace(/\.$/, "");
    return left(
      `git refused the fast-forward: ${reason || "no reason given"}`,
      `To see why: ${at} merge --ff-only ${shellWord(ref)}`,
    );
  }
  return {
    lines: [
      `✓ Brought the main checkout at ${path} up to ${ref}, so this session's skills are the newest.`,
    ],
    forwarded: true,
  };
}

/** Each ticket's state as the hook prints it, held until the end: its
 * lines, the hook's exit, and whether the lines are the one that says the
 * config can't be read. */
export type Tickets = { code: number; lines: string[]; config: boolean };

export type Deps = {
  /** The checkout the session starts in. */
  dir: string;
  /** The folder the hook's input gives as the session's own, if any. */
  cwd?: string;
  /** The sources of the default branch's name. */
  branch: BranchDeps;
  out: (text: string) => void;
  /** Each ticket's state, and the hook's exit. */
  tickets: () => Promise<Tickets>;
  /** Why the lock is stale, or null when it is current or there is no
   * Lunamill here. */
  stale?: () => Promise<string | null>;
  /** Makes the session's record, with now as first seen, when it has
   * none. */
  record?: () => Promise<void>;
  /** Git in a folder; `gitIn` when left out. */
  git?: (dir: string) => Git;
  fastForward?: FastForward;
};

/** The default branch and its remote, or the line that says why either
 * could not be told. */
async function baseOf(d: BranchDeps): Promise<Base | string> {
  try {
    const branch = await needDefaultBranch(d);
    return { remote: await repositoryRemote(d), branch };
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

export async function main(d: Deps): Promise<number> {
  await d.record?.().catch(() => {});
  const git = d.git ?? gitIn;
  const base = await baseOf(d.branch);
  const tree = worktreeSession(git, d.dir, d.cwd);
  const state = repositoryState(git(tree?.worktree ?? d.dir), base);
  // A stale lock stops every command but `lunamill sync`, so the session is
  // told now, and starts anyway.
  const stale = await d.stale?.().catch(() => null);
  const tickets = await d.tickets();
  // Everything that loads a module ran above: a fast-forward of a checkout
  // Lunamill runs from replaces the files a late import would read.
  const checkout =
    tree && typeof base !== "string"
      ? mainCheckoutLine(
          git(tree.main),
          d.fastForward ?? fastForwardIn,
          base,
          tree.main,
        )
      : null;
  const behind = installBehind(d.dir);

  d.out(state.join("\n"));
  if (checkout) d.out(`\n${checkout.lines.join("\n")}\n`);
  if (behind) d.out(`\n${behind}\n`);
  // After a fast-forward, what the config said was read from files it has
  // since replaced, so it could be false.
  const forwarded = checkout?.forwarded ?? false;
  if (stale && !forwarded) d.out(`\n${stale}\n`);
  if (!(forwarded && tickets.config)) for (const l of tickets.lines) d.out(l);
  return tickets.code;
}

/** The `cwd` of a hook's input, or undefined. */
export function cwdOf(input: string): string | undefined {
  try {
    const cwd = (JSON.parse(input) as { cwd?: unknown }).cwd;
    return typeof cwd === "string" && cwd ? cwd : undefined;
  } catch {
    return undefined;
  }
}

/** `lunamill session-start`. */
export async function run(): Promise<number> {
  const dir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  try {
    process.chdir(dir);
  } catch {
    return 0;
  }
  const branch = branchDeps(dir);
  // Read here, and the record's module inside `record`, whose failure is
  // caught: it needs the dependencies, and the `npm ci` line is for a
  // checkout without them.
  const { readInput } = await import("./lib/hook-input.mts");
  const input = await readInput().catch(() => "");
  const code = await main({
    dir,
    cwd: cwdOf(input),
    branch,
    out: say.plainPrinter(),
    record: async () => {
      const { recordOf } = await import("./session-end.mts");
      await recordOf({
        env: process.env,
        input,
        repository: () => branch.repository(),
        now: () => new Date(),
      });
    },
    stale: async () => {
      const { defaultDeps, CONFIG_FILE, staleOf } =
        await import("./config.mts");
      if (!existsSync(join(dir, CONFIG_FILE))) return null;
      return staleOf(defaultDeps(dir));
    },
    // What each ticket's board card says, and who is working on it. The
    // status command enforces its own time limit, since a hook the harness
    // kills prints nothing.
    tickets: async () => {
      const error = console.error;
      console.error = () => {};
      try {
        return await (await import("./status.mts")).hookOutput();
      } catch {
        return { code: 0, lines: [], config: false };
      } finally {
        console.error = error;
      }
    },
  });
  // The tickets' time limit, and a read it cut short, are still pending and
  // would hold the hook open; it ends with its last line.
  process.exit(code);
}
