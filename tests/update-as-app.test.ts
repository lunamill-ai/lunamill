// `lunamill update --pull-requests` as an organization's App: each update's
// commit is made on GitHub, never pushed. Git is real here, and GitHub is
// the checkout's own remote behind the REST calls that make a commit, so a
// test reads what landed there.
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { githubCodeHost } from "../src/code-host/github.mts";
import { GhError } from "../src/lib/gh.mts";
import { HttpError, type Transport } from "../src/tickets/transport.mts";
import {
  main,
  updatePoller,
  type PresetPin,
  type UpdateDeps,
} from "../src/update.mts";
import { POLLER_FILE, pollerWorkflow } from "../src/workflow-files.mts";
import { into } from "./printed";

const PR = ["--pull-requests"];
const UPDATE = "lunamill-update/lunamill-0.3.0";
const BINARY = Buffer.from([0x89, 0x50, 0xff, 0xfe, 0x00, 0x0a, 0xc3, 0x28]);
const POLLER = pollerWorkflow({
  owner: "acme",
  version: "0.2.0",
  pollMinutes: 30,
});

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true });
});

const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "A",
  GIT_AUTHOR_EMAIL: "a@example.com",
  GIT_COMMITTER_NAME: "A",
  GIT_COMMITTER_EMAIL: "a@example.com",
};

const put = (root: string, path: string, content: string | Buffer) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};

const gitIn = (cwd: string) => (args: string[], input?: string | Buffer) =>
  execFileSync("git", args, { cwd, input, env: ENV, stdio: "pipe" });

const template = mkdtempSync(join(tmpdir(), "lunamill-as-app-"));
afterAll(() => rmSync(template, { recursive: true }));
beforeAll(() => {
  const root = join(template, "checkout");
  gitIn(template)(["init", "-q", "--bare", "-b", "main", "remote.git"]);
  gitIn(template)(["init", "-q", "-b", "main", "checkout"]);
  const git = gitIn(root);
  // Relative, so a copy of both reaches its own.
  git(["remote", "add", "origin", "../remote.git"]);
  put(root, "a.md", "one\n");
  put(root, "gone.md", "gone\n");
  put(root, "old/moved.md", "a file that moves\n");
  put(root, POLLER_FILE, POLLER);
  git(["add", "-A"]);
  git(["commit", "-qm", "First"]);
  git(["push", "-q", "origin", "main"]);
  git(["remote", "set-head", "origin", "main"]);
});

/** A checkout of a repository, and the repository it was cloned from. */
function repository() {
  const dir = mkdtempSync(join(tmpdir(), "lunamill-as-app-"));
  dirs.push(dir);
  cpSync(template, dir, { recursive: true });
  const root = join(dir, "checkout");
  return {
    dir,
    root,
    git: gitIn(root),
    onRemote: gitIn(join(dir, "remote.git")),
  };
}

type Repository = ReturnType<typeof repository>;

/** GitHub's REST calls for a commit, answered by the remote's own git.
 * `fails` gives the error a call is refused with, if any. */
function github(
  repo: Repository,
  fails: (call: string, body: any) => Error | null = () => null,
) {
  const calls: { call: string; body: any }[] = [];
  const run = (args: string[], input?: string | Buffer) =>
    repo.onRemote(args, input).toString().trim();
  const answer = (call: string, body: any): unknown => {
    if (call === "POST blobs")
      return {
        sha: run(
          ["hash-object", "-w", "--stdin"],
          Buffer.from(body.content, "base64"),
        ),
      };
    if (call === "POST trees") {
      run(["read-tree", body.base_tree]);
      for (const { path, mode, sha } of body.tree)
        run(
          ["update-index", "--index-info"],
          `${sha ? mode : "0"} ${sha ?? "0".repeat(40)}\t${path}\n`,
        );
      return { sha: run(["write-tree"]) };
    }
    if (call === "POST commits")
      return {
        sha: run([
          ...["commit-tree", body.tree, "-m", body.message],
          ...body.parents.flatMap((p: string) => ["-p", p]),
        ]),
      };
    if (call === "POST refs") {
      if (run(["for-each-ref", body.ref]))
        throw new HttpError(422, "", "Reference already exists");
      return run(["update-ref", body.ref, body.sha]);
    }
    const [, ref] = /^PATCH (refs\/heads\/.+)$/.exec(call) ?? [];
    if (ref) return run(["update-ref", ref, body.sha]);
    throw new Error(`unexpected call: ${call}`);
  };
  const transport = {
    rest: async (method, path, o) => {
      const call = `${method} ${path.replace("repos/acme/widgets/git/", "")}`;
      calls.push({ call, body: o?.body });
      const error = fails(call, o?.body);
      if (error) throw error;
      return answer(call, o?.body);
    },
  } as Transport;
  const host = githubCodeHost({ transport, repository: "acme/widgets" });
  return { host, calls };
}

/** What a sync writes: a file rewritten, one new, one deleted, one moved,
 * one a program, and one binary. */
function syncWrites(root: string) {
  put(root, "a.md", "two\n");
  put(root, "new/b.md", "new\n");
  rmSync(join(root, "gone.md"));
  renameSync(join(root, "old/moved.md"), join(root, "new/moved.md"));
  put(root, "bin/run.sh", "#!/bin/sh\n");
  chmodSync(join(root, "bin/run.sh"), 0o755);
  put(root, "logo.png", BINARY);
}

function asApp(
  o: {
    fails?: Parameters<typeof github>[1];
    pins?: PresetPin[];
    asApp?: boolean;
  } = {},
) {
  const repo = repository();
  const { host, calls } = github(repo, o.fails);
  const out: string[] = [];
  const ran: string[] = [];
  const opened: { number: number; branch: string }[] = [];
  const reach = {
    newestRelease: async () => "0.3.0",
    git: (args: string[]) => {
      ran.push(args[0]!);
      return repo.git(args).toString();
    },
    gitBytes: (args: string[]) => repo.git(args),
    asApp: o.asApp ?? true,
    makeCommit: host.makeCommit,
    defaultBranch: async () => "main",
    remote: async () => "origin",
    pulls: {
      lastForBranch: async (branch: string) => {
        const found = opened.find((p) => p.branch === branch);
        return found ? { number: found.number, state: "open" as const } : null;
      },
      create: async ({ head }: { head: string }) => {
        opened.push({ number: 41 + opened.length, branch: head });
        return opened.at(-1)!.number;
      },
      listOpen: async () => [],
      comment: async () => 1,
      close: async () => {},
    },
    releaseNotes: () => "https://example.com",
    out: into(out),
  };
  const deps: UpdateDeps = {
    ...reach,
    hasSettings: () => true,
    own: false,
    version: () => "0.2.0",
    presets: {
      pins: () => o.pins ?? [],
      newest: async () => "8d04e7b0000000000000000000000000000000bb",
      differs: async () => true,
      move: async ([move]) => put(repo.root, "preset", move!.name),
      changes: async () => ["changes"],
    },
    sync: async (version) => {
      if (version) syncWrites(repo.root);
      return { code: 0, lines: [] };
    },
  };
  return {
    ...repo,
    run: () => main(PR, deps),
    runPoller: () =>
      updatePoller(PR, {
        ...reach,
        read: () => readFileSync(join(repo.root, POLLER_FILE), "utf8"),
        write: (text) => put(repo.root, POLLER_FILE, text),
      }),
    out,
    ran,
    calls,
    opened,
    branches: () =>
      repo
        .onRemote(["for-each-ref", "--format=%(refname:short)", "refs/heads"])
        .toString()
        .trim()
        .split("\n"),
    show: (what: string) => repo.onRemote(["show", what]),
    log: (format: string, branch = UPDATE) =>
      repo
        .onRemote(["log", "-1", `--format=${format}`, branch])
        .toString()
        .trim(),
  };
}

const preset = (name: string): PresetPin => ({
  name,
  repo: name,
  commit: "3f2a91c0000000000000000000000000000000aa",
});

describe("lunamill update --pull-requests, as an organization's App", () => {
  it("makes one commit on GitHub from the default branch's newest, titled as the pull request, and pushes nothing", async () => {
    const u = asApp();

    expect(await u.run()).toBe(0);
    expect(u.out).toEqual(["✓ Opened #41, Update Lunamill to 0.3.0"]);
    expect(u.opened).toEqual([{ number: 41, branch: UPDATE }]);
    expect(u.log("%P %s")).toBe(
      `${u.log("%H", "main")} Update Lunamill to 0.3.0`,
    );
    expect(u.ran).not.toContain("push");
  });

  it("puts exactly what the update wrote in that commit", async () => {
    const u = asApp();
    await u.run();

    const changes = u
      .onRemote([
        "diff",
        "--no-renames",
        "--summary",
        "--name-status",
        "main",
        UPDATE,
      ])
      .toString()
      .trim()
      .split("\n");
    expect(changes).toEqual([
      "M\ta.md",
      "A\tbin/run.sh",
      "D\tgone.md",
      "A\tlogo.png",
      "A\tnew/b.md",
      "A\tnew/moved.md",
      "D\told/moved.md",
    ]);
    expect(u.show(`${UPDATE}:a.md`).toString()).toBe("two\n");
    expect(u.show(`${UPDATE}:logo.png`)).toEqual(BINARY);
    expect(u.onRemote(["ls-tree", UPDATE, "bin/run.sh"]).toString()).toMatch(
      /^100755 /,
    );
  });

  it("opens nothing, and makes no branch, when the files on GitHub are not those written here", async () => {
    // GitHub loses the binary file's bytes.
    const u = asApp({
      fails: (call, body) => {
        if (call === "POST blobs" && body.content === BINARY.toString("base64"))
          body.content = "";
        return null;
      },
    });

    expect(await u.run()).toBe(1);
    expect(u.out).toEqual([
      "✗ The commit for Update Lunamill to 0.3.0 could not be made: its files on GitHub do not match those written here",
    ]);
    expect(u.opened).toEqual([]);
    expect(u.branches()).toEqual(["main"]);
  });

  it("replaces a branch an earlier run left with no pull request", async () => {
    const u = asApp();
    const left = u.git(["commit-tree", "HEAD^{tree}", "-m", "Left"]);
    u.git([
      "push",
      "-q",
      "origin",
      `+${left.toString().trim()}:refs/heads/${UPDATE}`,
    ]);

    expect(await u.run()).toBe(0);
    expect(u.log("%P %s")).toBe(
      `${u.log("%H", "main")} Update Lunamill to 0.3.0`,
    );
    expect(u.opened).toHaveLength(1);
  });

  it.each<[string, Error, string]>([
    [
      "the CLI's line",
      new GhError("gh api -X POST x: gh: Bad credentials (HTTP 401)", 1),
      "GitHub answered 401 Bad credentials",
    ],
    [
      "the CLI's line with no text",
      new GhError("gh api -X POST x: gh: HTTP 502", 1),
      "GitHub answered 502 Bad Gateway",
    ],
    [
      "the API's answer",
      new HttpError(403, "GitHub x answered 403", "Resource not accessible"),
      "GitHub answered 403 Resource not accessible",
    ],
    [
      "the API's answer with no text",
      new HttpError(502, "GitHub x answered 502"),
      "GitHub answered 502 Bad Gateway",
    ],
    [
      "an error with no status",
      new Error("connecting to api.github.com\ncheck your connection\n"),
      "check your connection",
    ],
  ])(
    "says why GitHub refused the commit, from %s",
    async (_, error, reason) => {
      const u = asApp({
        fails: (call) => (call === "POST commits" ? error : null),
      });

      expect(await u.run()).toBe(1);
      expect(u.out).toEqual([
        `✗ The commit for Update Lunamill to 0.3.0 could not be made: ${reason}`,
      ]);
      expect(u.opened).toEqual([]);
      expect(u.ran).not.toContain("push");
      expect(u.branches()).toEqual(["main"]);
    },
  );

  it("keeps the pull request before a refused update, opens the one after it, and opens the refused one at the next run", async () => {
    let down = true;
    const u = asApp({
      pins: [preset("acme/presets"), preset("foo/presets")],
      fails: (call, body) =>
        down && call === "POST commits" && body.message.includes("acme/")
          ? new GhError("gh api: gh: HTTP 502", 1)
          : null,
    });

    expect(await u.run()).toBe(1);
    expect(u.out).toEqual([
      "✓ Opened #41, Update Lunamill to 0.3.0",
      "✗ The commit for Update acme/presets to 8d04e7b could not be made: GitHub answered 502 Bad Gateway",
      "✓ Opened #42, Update foo/presets to 8d04e7b",
    ]);
    // The one after it holds its own change alone.
    expect(
      u.show("lunamill-update/foo-presets-8d04e7b:preset").toString(),
    ).toBe("foo/presets");

    down = false;
    u.out.length = 0;
    expect(await u.run()).toBe(0);
    expect(u.out).toEqual([
      "- #41, Update Lunamill to 0.3.0, is still open",
      "✓ Opened #43, Update acme/presets to 8d04e7b",
      "- #42, Update foo/presets to 8d04e7b, is still open",
    ]);
  });

  it("makes the commit that raises an organization's poller on GitHub too", async () => {
    const u = asApp();

    expect(await u.runPoller()).toBe(0);
    expect(u.out).toEqual(["✓ Opened #41, Update Lunamill to 0.3.0"]);
    expect(u.ran).not.toContain("push");
    expect(u.show(`${UPDATE}:${POLLER_FILE}`).toString()).toBe(
      POLLER.replace("poller.yml@v0.2.0", "poller.yml@v0.3.0"),
    );
  });

  it("exits 1 when the commit that raises an organization's poller is refused", async () => {
    const u = asApp({ fails: () => new GhError("gh api: gh: HTTP 502", 1) });

    expect(await u.runPoller()).toBe(1);
    expect(u.out).toEqual([
      "✗ The commit for Update Lunamill to 0.3.0 could not be made: GitHub answered 502 Bad Gateway",
    ]);
    expect(u.opened).toEqual([]);
  });
});

describe("the command, told whether it acts as the App by LUNAMILL_APP_SLUG", () => {
  /** Runs the command where an organization's poller is, with a `gh` that
   * refuses every commit it is asked to make. */
  function command(env: Record<string, string>) {
    const repo = repository();
    const bin = join(repo.dir, "bin");
    mkdirSync(bin);
    writeFileSync(
      join(bin, "gh"),
      `#!/bin/bash
case "$*" in
  *releases/latest*) echo '{"tag_name":"v0.3.0"}' ;;
  *git/blobs*) echo "gh: HTTP 502" >&2; exit 1 ;;
  *"-X POST"*/pulls*) echo '{"number":59}' ;;
  *) echo '[]' ;;
esac
`,
      { mode: 0o755 },
    );
    const { LUNAMILL_APP_SLUG: _, ...clean } = ENV as Record<string, string>;
    const r = spawnSync(
      "node",
      [join(import.meta.dirname, "..", "bin", "lunamill.js"), "update", ...PR],
      {
        cwd: repo.root,
        encoding: "utf8",
        env: {
          ...clean,
          PATH: `${bin}:${process.env.PATH}`,
          GITHUB_REPOSITORY: "acme/lunamill-config",
          GITHUB_EVENT_PATH: "",
          ...env,
        },
      },
    );
    const pushed = repo.onRemote(["branch", "--list", UPDATE]).toString();
    return {
      code: r.status,
      out: r.stdout,
      err: r.stderr,
      pushed: pushed.trim(),
    };
  }

  it("asks GitHub for the commit when it names the App, and says in one line that GitHub refused it", () => {
    const r = command({ LUNAMILL_APP_SLUG: "lunamill-acme" });

    expect(r).toEqual({
      code: 1,
      out: "✗ The commit for Update Lunamill to 0.3.0 could not be made: GitHub answered 502 Bad Gateway\n",
      err: expect.not.stringContaining("Error"),
      pushed: "",
    });
  });

  it.each([[{}], [{ LUNAMILL_APP_SLUG: "" }]])(
    "commits with git and pushes with %j",
    (env) => {
      const r = command(env as Record<string, string>);

      expect(r).toMatchObject({
        code: 0,
        out: "✓ Opened #59, Update Lunamill to 0.3.0\n",
        pushed: UPDATE,
      });
    },
  );
});
