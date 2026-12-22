// `lunamill update`: lunamill to its newest release and each preset to
// its newest commit, by hand in the working tree, or as one pull request
// for each in the Updates job.
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkoutKind,
  lockTextAt,
  main,
  pollerRepository,
  settingsNow,
  syncCommand,
  updatePoller,
  type PollerDeps,
  type PresetPin,
  type UpdateDeps,
} from "../src/update.mts";
import { lockedVersion, pinsOf, PresetError } from "../src/preset.mts";
import { NoRemote } from "../src/lib/default-branch.mts";
import { TOOLS } from "../src/tools.mts";
import { pollerWorkflow } from "../src/workflow-files.mts";
import { writeSettings } from "./locked.ts";
import { CODE_HOST_YAML } from "./settings-fixture.ts";
import { into } from "./printed";

const pin = (name: string, commit: string): PresetPin => ({
  name,
  repo: name.split("//")[0]!,
  commit,
});
const OLD = "3f2a91c0000000000000000000000000000000aa";
const NEW = "8d04e7b0000000000000000000000000000000bb";

type Setup = {
  version?: string;
  newest?: string | Error;
  own?: boolean;
  settings?: boolean;
  pins?: PresetPin[];
  /** Each repository's newest commit, or why it cannot be read. */
  heads?: Record<string, string | Error>;
  /** The presets whose own files differ at the newest commit. */
  changed?: string[];
  /** The presets whose two commits cannot be compared, and why. */
  uncompared?: Record<string, Error>;
  /** A preset whose newest commit is not one a preset can be, and why. */
  refused?: { name: string; said: string };
  /** What the sync prints, by the version it runs at. */
  synced?: string[];
  /** The last pull request of a branch. */
  branches?: Record<
    string,
    { number: number; state: "open" | "closed" | "merged" }
  >;
  /** Open pull requests, as their numbers and branches. */
  open?: { number: number; branch: string }[];
  /** `git status --porcelain` after the sync. */
  status?: string;
  /** The sync's exit code. */
  syncCode?: number;
  /** The name of the repository's remote, origin unless given, or why it
   * cannot be told. */
  remote?: string | Error;
};

/** Not the App: git commits and pushes. */
const withoutApp = {
  asApp: false,
  gitBytes: () => expect.fail("read a file's bytes"),
  makeCommit: () => expect.fail("made a commit on the code host"),
};

function update(o: Setup = {}) {
  const out: string[] = [];
  const looks: string[] = [];
  const calls: string[] = [];
  const bodies: string[] = [];
  const compared: string[] = [];
  let next = 41;
  const d: UpdateDeps = {
    hasSettings: () => o.settings ?? true,
    own: o.own ?? false,
    version: () => o.version ?? "0.2.0",
    newestRelease: async () => {
      if (o.newest instanceof Error) throw o.newest;
      return o.newest ?? "0.3.0";
    },
    presets: {
      pins: () => o.pins ?? [],
      newest: async (repo) => {
        const head = o.heads?.[repo] ?? NEW;
        if (head instanceof Error) throw head;
        return head;
      },
      differs: async (p) => {
        const why = o.uncompared?.[p.name];
        if (why) throw why;
        return (o.changed ?? []).includes(p.name);
      },
      move: async (moves) => {
        if (moves.some((m) => m.name === o.refused?.name))
          throw new PresetError(o.refused!.said);
        calls.push(
          `move ${moves.map((m) => m.name).join(",")} ${moves[0]!.commit.slice(0, 7)}`,
        );
      },
      changes: async (ref) => {
        compared.push(ref);
        return [
          "acme/lunamill-config 3f2a91c → 8d04e7b",
          "",
          "Changes here:",
          "- x",
        ];
      },
    },
    sync: async (version) => {
      calls.push(`sync ${version ?? "as locked"}`);
      return {
        code: o.syncCode ?? 0,
        lines: o.synced ?? [
          "wrote .lunamill/config.lock",
          "wrote a",
          "deleted b",
        ],
      };
    },
    git: (args) => {
      calls.push(`git ${args.join(" ")}`);
      return args[0] === "status" ? (o.status ?? "") : "";
    },
    ...withoutApp,
    defaultBranch: async () => "main",
    remote: async () => {
      if (o.remote instanceof Error) throw o.remote;
      return o.remote ?? "origin";
    },
    pulls: {
      lastForBranch: async (branch) => o.branches?.[branch] ?? null,
      create: async (pull) => {
        calls.push(
          `open ${pull.head}: ${pull.title}${pull.draft ? " (draft)" : ""}`,
        );
        bodies.push(pull.body);
        return next++;
      },
      listOpen: async () =>
        (o.open ?? []).map(({ number, branch }) => ({
          number,
          head: { branch },
        })),
      comment: async (pull, body) => {
        calls.push(`comment ${pull}: ${body}`);
        return 1;
      },
      close: async (pull) => {
        calls.push(`close ${pull}`);
      },
    },
    releaseNotes: (version) => `https://example.com/releases/v${version}`,
    out: into(out, looks),
  };
  return {
    run: (argv: string[] = []) => main(argv, d),
    out,
    looks,
    calls,
    bodies,
    compared,
  };
}

const TWO = [
  pin("acme/lunamill-config", OLD),
  pin("acme/lunamill-config//node", OLD),
];

describe("lunamill update, by hand", () => {
  it("raises Lunamill and each changed preset, syncs once at the new version, and says what it wrote", async () => {
    const u = update({ pins: TWO, changed: ["acme/lunamill-config"] });
    expect(await u.run()).toBe(0);
    expect(u.out).toEqual([
      "Lunamill 0.2.0 → 0.3.0",
      "acme/lunamill-config 3f2a91c → 8d04e7b",
      "acme/lunamill-config//node is at its newest commit, 3f2a91c.",
      "✓ Wrote 2 files and deleted 1. Commit them on a branch and open a pull request.",
    ]);
    expect(u.calls).toEqual([
      "move acme/lunamill-config 8d04e7b",
      "sync 0.3.0",
    ]);
  });

  it("dims each old value and has each new one in bold", async () => {
    const u = update({ pins: TWO, changed: ["acme/lunamill-config"] });
    await u.run();
    expect(u.looks.slice(0, 2)).toEqual([
      "Lunamill {skip:0.2.0} → {name:0.3.0}",
      "acme/lunamill-config {skip:3f2a91c} → {name:8d04e7b}",
    ]);
  });

  it("says why a preset's newest commit is refused, and moves and syncs nothing", async () => {
    const u = update({
      pins: [pin("acme/lunamill-config", OLD), pin("foo/presets//bar", OLD)],
      changed: ["acme/lunamill-config", "foo/presets//bar"],
      refused: {
        name: "foo/presets//bar",
        said: "foo/presets//bar: pr-review.rounds: must be a whole number above zero",
      },
    });
    expect(await u.run()).toBe(1);
    expect(u.out).toEqual([
      "Lunamill 0.2.0 → 0.3.0",
      "acme/lunamill-config 3f2a91c → 8d04e7b",
      "foo/presets//bar 3f2a91c → 8d04e7b",
      "foo/presets//bar: pr-review.rounds: must be a whole number above zero",
    ]);
    expect(u.calls).toEqual([]);
  });

  it("counts one file as one, and names no deletion when there was none", async () => {
    const u = update({ synced: ["wrote .lunamill/config.lock"] });
    await u.run();
    expect(u.out.at(-1)).toBe(
      "✓ Wrote 1 file. Commit them on a branch and open a pull request.",
    );
  });

  it("leaves a preset whose newest commit changed none of its own files where it is", async () => {
    const u = update({ version: "0.3.0", pins: TWO, changed: [] });
    expect(await u.run()).toBe(0);
    expect(u.calls).toEqual([]);
  });

  it.each<[PresetPin[], string]>([
    [[], "."],
    [[TWO[0]!], ", and acme/lunamill-config is at its newest commit."],
    [TWO, ", and both presets are at their newest commits."],
    [
      [...TWO, pin("acme/go", OLD)],
      ", and all 3 presets are at their newest commits.",
    ],
  ])("says there is nothing to update, with %j", async (pins, end) => {
    const u = update({ version: "0.3.0", pins });
    expect(await u.run()).toBe(0);
    expect(u.out).toEqual([
      `✓ Nothing to update: Lunamill is 0.3.0, the newest release${end}`,
    ]);
    expect(u.calls).toEqual([]);
  });

  it("does not take Lunamill back from a version newer than the newest release", async () => {
    const u = update({ version: "0.4.0" });
    await u.run();
    expect(u.calls).toEqual([]);
  });

  it("says which preset it could not read, goes on with the rest, and exits 0", async () => {
    const u = update({
      version: "0.3.0",
      pins: [pin("foo/old-presets", OLD), TWO[0]!],
      heads: { "foo/old-presets": new Error("not found, or private") },
      changed: ["acme/lunamill-config"],
    });
    expect(await u.run()).toBe(0);
    expect(u.out).toEqual([
      "? foo/old-presets could not be read: not found, or private. To stop following it: lunamill preset remove foo/old-presets",
      "acme/lunamill-config 3f2a91c → 8d04e7b",
      "✓ Wrote 2 files and deleted 1. Commit them on a branch and open a pull request.",
    ]);
  });

  it("says which preset it could not compare, and still updates Lunamill and the rest", async () => {
    const u = update({
      pins: [pin("acme/gone", OLD), TWO[0]!],
      uncompared: {
        "acme/gone": new Error(
          "fatal: remote error: upload-pack: not our ref 3f2a91c.",
        ),
      },
      changed: ["acme/lunamill-config"],
    });
    expect(await u.run()).toBe(0);
    expect(u.out).toEqual([
      "? acme/gone could not be read: fatal: remote error: upload-pack: not our ref 3f2a91c. To stop following it: lunamill preset remove acme/gone",
      "Lunamill 0.2.0 → 0.3.0",
      "acme/lunamill-config 3f2a91c → 8d04e7b",
      "✓ Wrote 2 files and deleted 1. Commit them on a branch and open a pull request.",
    ]);
  });

  it("moves presets only in Lunamill's own repository, which runs its source", async () => {
    const u = update({
      own: true,
      pins: [TWO[0]!],
      changed: ["acme/lunamill-config"],
    });
    await u.run();
    expect(u.out[0]).toBe("acme/lunamill-config 3f2a91c → 8d04e7b");
    expect(u.calls).toEqual([
      "move acme/lunamill-config 8d04e7b",
      "sync as locked",
    ]);
  });

  it("stops where Lunamill is not set up", async () => {
    const u = update({ settings: false });
    expect(await u.run()).toBe(1);
    expect(u.out).toEqual([
      ".lunamill/config.yaml is missing. Run: lunamill init",
    ]);
  });

  it("stops, changing nothing, when the newest release cannot be read", async () => {
    const u = update({ newest: new Error("HTTP 503") });
    expect(await u.run()).toBe(1);
    expect(u.out).toEqual(["✗ The newest release could not be read: HTTP 503"]);
    expect(u.calls).toEqual([]);
  });

  it("exits with the sync's code when the sync fails, and claims nothing was written", async () => {
    const u = update({ syncCode: 1 });
    expect(await u.run()).toBe(1);
    expect(u.out).toEqual(["Lunamill 0.2.0 → 0.3.0"]);
  });
});

describe("lunamill update --pull-requests", () => {
  const PR = ["--pull-requests"];

  it("still opens Lunamill's pull request when a preset's commits cannot be compared", async () => {
    const u = update({
      pins: [pin("acme/gone", OLD)],
      uncompared: { "acme/gone": new Error("fatal: not our ref 3f2a91c") },
    });
    expect(await u.run(PR)).toBe(0);
    expect(u.out).toEqual([
      "✓ Opened #41, Update Lunamill to 0.3.0",
      "? acme/gone could not be read: fatal: not our ref 3f2a91c. To stop following it: lunamill preset remove acme/gone",
    ]);
  });

  it("opens one pull request for Lunamill and one for each preset repository, each from the default branch", async () => {
    const u = update({
      pins: [...TWO, pin("foo/presets//bar", OLD)],
      changed: [
        "acme/lunamill-config",
        "acme/lunamill-config//node",
        "foo/presets//bar",
      ],
      status:
        " M .lunamill/config.lock\n M .claude/skills/lunamill-build/SKILL.md\n?? .github/workflows/lunamill.yml\n D .github/workflows/lunamill-check.yml\n",
    });
    expect(await u.run(PR)).toBe(0);
    expect(u.out).toEqual([
      "✓ Opened #41, Update Lunamill to 0.3.0",
      "✓ Opened #42, Update acme/lunamill-config to 8d04e7b",
      "✓ Opened #43, Update foo/presets to 8d04e7b",
    ]);
    expect(u.calls).toEqual([
      "git fetch origin main",
      "git switch -C lunamill-update/lunamill-0.3.0 origin/main",
      "sync 0.3.0",
      "git status --porcelain",
      "git add -A",
      "git commit -m Update Lunamill to 0.3.0",
      "git push -u origin lunamill-update/lunamill-0.3.0",
      "open lunamill-update/lunamill-0.3.0: Update Lunamill to 0.3.0",
      "git switch --detach origin/main",
      "git switch -C lunamill-update/acme-lunamill-config-8d04e7b origin/main",
      "move acme/lunamill-config,acme/lunamill-config//node 8d04e7b",
      "sync as locked",
      "git add -A",
      "git commit -m Update acme/lunamill-config to 8d04e7b",
      "git push -u origin lunamill-update/acme-lunamill-config-8d04e7b",
      "open lunamill-update/acme-lunamill-config-8d04e7b: Update acme/lunamill-config to 8d04e7b",
      "git switch --detach origin/main",
      "git switch -C lunamill-update/foo-presets-8d04e7b origin/main",
      "move foo/presets//bar 8d04e7b",
      "sync as locked",
      "git add -A",
      "git commit -m Update foo/presets to 8d04e7b",
      "git push -u origin lunamill-update/foo-presets-8d04e7b",
      "open lunamill-update/foo-presets-8d04e7b: Update foo/presets to 8d04e7b",
      "git switch --detach origin/main",
    ]);
  });

  it("opens no pull request for a preset whose newest commit is refused, opens the others, and exits 1", async () => {
    const said =
      "acme/lunamill-config: pr-review.rounds: must be a whole number above zero";
    const u = update({
      pins: [TWO[0]!, pin("foo/presets//bar", OLD), pin("acme/gone", OLD)],
      changed: ["acme/lunamill-config", "foo/presets//bar"],
      refused: { name: "acme/lunamill-config", said },
      heads: { "acme/gone": new Error("not found") },
    });
    expect(await u.run(PR)).toBe(1);
    expect(u.out).toEqual([
      "✓ Opened #41, Update Lunamill to 0.3.0",
      said,
      "✓ Opened #42, Update foo/presets to 8d04e7b",
      "? acme/gone could not be read: not found. To stop following it: lunamill preset remove acme/gone",
    ]);
    expect(u.calls.filter((c) => /^(open|close|move)/.test(c))).toEqual([
      "open lunamill-update/lunamill-0.3.0: Update Lunamill to 0.3.0",
      "move foo/presets//bar 8d04e7b",
      "open lunamill-update/foo-presets-8d04e7b: Update foo/presets to 8d04e7b",
    ]);
  });

  it("fetches from, branches from, compares with, and pushes to the repository's remote, whatever it is called", async () => {
    const u = update({
      pins: [TWO[0]!],
      changed: ["acme/lunamill-config"],
      remote: "upstream",
    });
    expect(await u.run(PR)).toBe(0);
    expect(u.calls.filter((c) => /upstream|origin/.test(c))).toEqual([
      "git fetch upstream main",
      "git switch -C lunamill-update/lunamill-0.3.0 upstream/main",
      "git push -u upstream lunamill-update/lunamill-0.3.0",
      "git switch --detach upstream/main",
      "git switch -C lunamill-update/acme-lunamill-config-8d04e7b upstream/main",
      "git push -u upstream lunamill-update/acme-lunamill-config-8d04e7b",
      "git switch --detach upstream/main",
    ]);
    expect(u.compared).toEqual(["upstream/main"]);
  });

  it("prints the line that names the repository, and opens nothing, when no remote is the settings' repository", async () => {
    const line =
      "✗ repository: .lunamill/config.yaml says o/r, and no remote here is o/r. Add the remote, or change the line and run lunamill sync.";
    const u = update({ remote: new NoRemote(line) });

    expect(await u.run(PR)).toBe(1);
    expect(u.out).toEqual([line]);
    expect(u.calls).toEqual([]);
  });

  it("describes Lunamill's by its versions, each file the sync changed but the lock, and the release's notes", async () => {
    const u = update({
      status:
        " M .lunamill/config.lock\n M .claude/skills/lunamill-build/SKILL.md\n?? .github/workflows/lunamill.yml\n D .github/workflows/lunamill-check.yml\n",
    });
    await u.run(PR);
    expect(u.bodies).toEqual([
      [
        "Lunamill 0.2.0 → 0.3.0",
        "",
        "Changes here:",
        "- .claude/skills/lunamill-build/SKILL.md, rewritten",
        "- .github/workflows/lunamill.yml, new",
        "- .github/workflows/lunamill-check.yml, deleted",
        "",
        "Release notes: https://example.com/releases/v0.3.0",
      ].join("\n"),
    ]);
  });

  it("describes a preset's by what lunamill preset changes prints", async () => {
    const u = update({
      version: "0.3.0",
      pins: [TWO[0]!],
      changed: ["acme/lunamill-config"],
    });
    await u.run(PR);
    expect(u.bodies).toEqual([
      "acme/lunamill-config 3f2a91c → 8d04e7b\n\nChanges here:\n- x",
    ]);
  });

  it("opens none where that update's branch has a pull request, open, closed, or merged", async () => {
    const u = update({
      pins: [pin("foo/presets", OLD), pin("foo/tools", OLD)],
      changed: ["foo/presets", "foo/tools"],
      branches: {
        "lunamill-update/lunamill-0.3.0": { number: 30, state: "merged" },
        "lunamill-update/foo-presets-8d04e7b": { number: 38, state: "open" },
        "lunamill-update/foo-tools-8d04e7b": { number: 39, state: "closed" },
      },
    });
    expect(await u.run(PR)).toBe(0);
    expect(u.out).toEqual([
      "- Update Lunamill to 0.3.0 was closed, so it is not opened again",
      "- #38, Update foo/presets to 8d04e7b, is still open",
      "- Update foo/tools to 8d04e7b was closed, so it is not opened again",
    ]);
    expect(u.calls.filter((c) => c.startsWith("open"))).toEqual([]);
  });

  it("closes an older open pull request for the same thing, naming the one that replaced it, and no other", async () => {
    const u = update({
      open: [
        { number: 35, branch: "lunamill-update/lunamill-0.2.5" },
        { number: 36, branch: "lunamill-update/lunamill-config-1234567" },
        { number: 37, branch: "feature/lunamill-update" },
      ],
    });
    await u.run(PR);
    expect(u.calls.filter((c) => /^(comment|close)/.test(c))).toEqual([
      "comment 35: Superseded by #41.",
      "close 35",
    ]);
  });

  it("opens the pull request ready, since nothing else would mark it so", async () => {
    const u = update();
    await u.run(PR);
    expect(u.calls.some((c) => c.includes("(draft)"))).toBe(false);
  });

  it("says there is nothing to update, and touches no branch, when nothing is behind", async () => {
    const u = update({ version: "0.3.0", pins: TWO });
    expect(await u.run(PR)).toBe(0);
    expect(u.out).toEqual([
      "✓ Nothing to update: Lunamill is 0.3.0, the newest release, and both presets are at their newest commits.",
    ]);
    expect(u.calls).toEqual([]);
  });
});

describe("lunamill update, where an organization's poller is", () => {
  const PR = ["--pull-requests"];
  const fileAt = (version: string) =>
    pollerWorkflow({ owner: "acme", version, pollMinutes: 30 });

  function poller(
    o: {
      newest?: string | Error;
      text?: string;
      last?: { number: number; state: "open" | "closed" | "merged" };
      open?: { number: number; branch: string }[];
      remote?: string;
    } = {},
  ) {
    const out: string[] = [];
    const calls: string[] = [];
    const bodies: string[] = [];
    let text = o.text ?? fileAt("0.4.0");
    const d: PollerDeps = {
      read: () => text,
      write: (next) => {
        calls.push("write");
        text = next;
      },
      newestRelease: async () => {
        if (o.newest instanceof Error) throw o.newest;
        return o.newest ?? "0.5.0";
      },
      git: (args) => {
        calls.push(`git ${args.join(" ")}`);
        return args[0] === "status"
          ? " M .github/workflows/lunamill-poller.yml\n"
          : "";
      },
      ...withoutApp,
      defaultBranch: async () => "main",
      remote: async () => o.remote ?? "origin",
      pulls: {
        lastForBranch: async (branch) =>
          branch === "lunamill-update/lunamill-0.5.0" ? (o.last ?? null) : null,
        create: async (pull) => {
          calls.push(
            `open ${pull.head} into ${pull.base}: ${pull.title}${pull.draft ? " (draft)" : ""}`,
          );
          bodies.push(pull.body);
          return 9;
        },
        listOpen: async () =>
          (o.open ?? []).map(({ number, branch }) => ({
            number,
            head: { branch },
          })),
        comment: async (pull, body) => {
          calls.push(`comment ${pull}: ${body}`);
          return 1;
        },
        close: async (pull) => {
          calls.push(`close ${pull}`);
        },
      },
      releaseNotes: (version) => `https://example.com/releases/v${version}`,
      out: into(out),
    };
    return {
      run: (argv: string[] = []) => updatePoller(argv, d),
      out,
      calls,
      bodies,
      text: () => text,
    };
  }

  it.each<[string[], "repository" | "poller" | null]>([
    [
      [".lunamill/config.yaml", ".github/workflows/lunamill-poller.yml"],
      "repository",
    ],
    [[".github/workflows/lunamill-poller.yml"], "poller"],
    [[".claude/lunamill.yaml"], "repository"],
    [[], null],
  ])(
    "is the checkout with that file and no settings: %j is %s",
    (files, kind) => {
      expect(checkoutKind((path) => files.includes(path))).toBe(kind);
    },
  );

  it("fetches from, branches from, and pushes to the remote it is given", async () => {
    const u = poller({ remote: "upstream" });

    expect(await u.run(PR)).toBe(0);
    expect(u.calls.filter((c) => /upstream|origin/.test(c))).toEqual([
      "git fetch upstream main",
      "git switch -C lunamill-update/lunamill-0.5.0 upstream/main",
      "git push -u upstream lunamill-update/lunamill-0.5.0",
      "git switch --detach upstream/main",
    ]);
  });

  it("opens one pull request that rewrites the version after poller.yml@v, as an update of Lunamill does", async () => {
    const u = poller();

    expect(await u.run(PR)).toBe(0);
    expect(u.out).toEqual(["✓ Opened #9, Update Lunamill to 0.5.0"]);
    expect(u.calls).toEqual([
      "git fetch origin main",
      "git switch -C lunamill-update/lunamill-0.5.0 origin/main",
      "write",
      "git status --porcelain",
      "git add -A",
      "git commit -m Update Lunamill to 0.5.0",
      "git push -u origin lunamill-update/lunamill-0.5.0",
      "open lunamill-update/lunamill-0.5.0 into main: Update Lunamill to 0.5.0",
      "git switch --detach origin/main",
    ]);
    expect(u.text()).toBe(fileAt("0.5.0"));
    expect(u.bodies).toEqual([
      [
        "Lunamill 0.4.0 → 0.5.0",
        "",
        "Changes here:",
        "- .github/workflows/lunamill-poller.yml, rewritten",
        "",
        "Release notes: https://example.com/releases/v0.5.0",
      ].join("\n"),
    ]);
  });

  it("leaves the cron line and everything else of the file as it was", async () => {
    const edited = fileAt("0.4.0").replace("*/30 * * * *", "*/15 * * * *");
    const u = poller({ text: edited });

    await u.run(PR);

    expect(u.text()).toBe(
      fileAt("0.5.0").replace("*/30 * * * *", "*/15 * * * *"),
    );
  });

  it.each<[{ number: number; state: "open" | "closed" | "merged" }, string]>([
    [
      { number: 7, state: "open" },
      "- #7, Update Lunamill to 0.5.0, is still open",
    ],
    [
      { number: 7, state: "closed" },
      "- Update Lunamill to 0.5.0 was closed, so it is not opened again",
    ],
  ])(
    "opens none where that release's pull request is %j",
    async (last, said) => {
      const u = poller({ last });

      expect(await u.run(PR)).toBe(0);
      expect(u.out).toEqual([said]);
      expect(u.calls).toEqual([]);
    },
  );

  it("closes an older open pull request for Lunamill, naming the one that replaced it", async () => {
    const u = poller({
      open: [
        { number: 5, branch: "lunamill-update/lunamill-0.4.5" },
        { number: 6, branch: "tidy-readme" },
      ],
    });

    await u.run(PR);

    expect(u.calls.filter((c) => /^(comment|close)/.test(c))).toEqual([
      "comment 5: Superseded by #9.",
      "close 5",
    ]);
  });

  it("prints the two versions and rewrites the file, by hand", async () => {
    const u = poller();

    expect(await u.run()).toBe(0);
    expect(u.out).toEqual(["Lunamill 0.4.0 → 0.5.0"]);
    expect(u.calls).toEqual(["write"]);
    expect(u.text()).toBe(fileAt("0.5.0"));
  });

  it.each([[[]], [PR]])(
    "changes nothing when the file names the newest release, or one newer, with %j",
    async (argv) => {
      for (const newest of ["0.4.0", "0.3.9"]) {
        const u = poller({ newest });

        expect(await u.run(argv)).toBe(0);
        expect(u.out).toEqual([
          "✓ Nothing to update: Lunamill is 0.4.0, the newest release.",
        ]);
        expect(u.calls).toEqual([]);
      }
    },
  );

  it("stops, changing nothing, when the newest release cannot be read", async () => {
    const u = poller({ newest: new Error("HTTP 503") });

    expect(await u.run(PR)).toBe(1);
    expect(u.out).toEqual(["✗ The newest release could not be read: HTTP 503"]);
    expect(u.calls).toEqual([]);
  });

  it("stops when the file names no release", async () => {
    const u = poller({
      text: fileAt("0.4.0").replace("poller.yml@v0.4.0", "poller.yml@main"),
    });

    expect(await u.run(PR)).toBe(1);
    expect(u.out).toEqual([
      "✗ .github/workflows/lunamill-poller.yml names no release of Lunamill after poller.yml@v. Write one there, such as poller.yml@v1.2.3.",
    ]);
    expect(u.calls).toEqual([]);
  });

  it("is the repository a run names, and the origin remote's otherwise", () => {
    const { repositoryOf } = TOOLS.codeHost.github!;
    const of = (env: Record<string, string>, remote: string | null) =>
      pollerRepository(env, () => remote, repositoryOf);
    const remote = "git@github.com:acme/lunamill-config.git";

    expect(of({ GITHUB_REPOSITORY: "acme/other" }, remote)).toBe("acme/other");
    expect(of({}, remote)).toBe("acme/lunamill-config");
    expect(of({}, null)).toBeNull();
    expect(of({}, "https://example.com/a/b.git")).toBeNull();
  });
});

describe("the sync lunamill update hands to the version it raised to", () => {
  it("is the single file itself, told the version to run as", () => {
    expect(
      syncCommand("0.4.0", { A: "1" }, ["/home/sam/.local/bin/lunamill"]),
    ).toEqual({
      command: "/home/sam/.local/bin/lunamill",
      args: ["sync"],
      env: { A: "1", LUNAMILL_VERSION: "0.4.0" },
    });
  });

  it("is Node and the checkout's launcher, run from source", () => {
    expect(
      syncCommand("0.4.0", {}, ["/usr/bin/node", "/repo/bin/lunamill.js"]),
    ).toMatchObject({
      command: "/usr/bin/node",
      args: ["/repo/bin/lunamill.js", "sync"],
    });
  });

  it("names no version when the update raised none", () => {
    expect(
      syncCommand(null, { A: "1" }, ["/home/sam/.local/bin/lunamill"]).env,
    ).toEqual({ A: "1" });
  });
});

describe("the settings lunamill update reads", () => {
  let repo: string;
  afterEach(() => rmSync(repo, { recursive: true, force: true }));
  const withSettings = (settings: string) => {
    repo = mkdtempSync(join(tmpdir(), "lunamill-update-"));
    writeSettings(repo, settings);
  };

  it("reads the settings file as it is now, edited since the last sync", async () => {
    withSettings(`version: 1\nrepository: o/r\n${CODE_HOST_YAML}\n`);
    appendFileSync(join(repo, ".lunamill/config.yaml"), "pr-review: true\n");
    const said: string[] = [];
    const settings = await settingsNow(repo, into(said));
    expect(said).toEqual([]);
    expect(settings?.prReview.enabled).toBe(true);
  });

  it("says what the settings lack in one line, and reads none", async () => {
    withSettings("version: 1\nrepository: o/r\ncode-host:\n  type: github\n");
    const said: string[] = [];
    expect(await settingsNow(repo, into(said))).toBeNull();
    expect(said).toEqual([
      expect.stringContaining("code-host.branch-name: is required"),
    ]);
  });

  it("says where each old name moved, and reads none", async () => {
    withSettings(
      `version: 1\nrepository: o/r\n${CODE_HOST_YAML}\nauto-merge:\n  allow: [docs/**]\ncommands:\n  build-setup: [make tools]\n`,
    );
    const said: string[] = [];
    expect(await settingsNow(repo, into(said))).toBeNull();
    expect(said.join("\n").split("\n")).toEqual([
      ".lunamill/config.yaml: auto-merge: moved to merge.automatic",
      ".lunamill/config.yaml: commands.build-setup: moved to commands.before-cloud-session",
    ]);
  });
});

describe("lunamill update in a checkout an earlier release set up", () => {
  let repo: string;
  afterEach(() => rmSync(repo, { recursive: true, force: true }));
  const old = () => {
    repo = mkdtempSync(join(tmpdir(), "lunamill-update-old-"));
    mkdirSync(join(repo, ".claude"));
    writeFileSync(
      join(repo, ".claude/lunamill.yaml"),
      `version: 1\nrepository: acme/web\n${CODE_HOST_YAML}\n`,
    );
    writeFileSync(
      join(repo, ".claude/lunamill.lock"),
      "version: 0.1.32\npresets:\n  - name: acme/lunamill-config\n    commit: c0a92bd\n",
    );
  };

  it("reads the repository from .claude/lunamill.yaml", async () => {
    old();
    const said: string[] = [];
    expect((await settingsNow(repo, into(said), true))?.repository).toBe(
      "acme/web",
    );
    expect(said).toEqual([]);
  });

  it("reads the version and the presets from .claude/lunamill.lock", async () => {
    old();
    const { load } = await import("js-yaml");
    const text = lockTextAt(repo);
    expect(lockedVersion(text)).toBe("0.1.32");
    expect(pinsOf(text, load).map((p) => p.name)).toEqual([
      "acme/lunamill-config",
    ]);
  });
});

describe("lunamill update, the command, in Lunamill's own repository", () => {
  // Signed out, as CI's unit tests are, since the preset is private: the
  // run is the same on every machine.
  it("reads the settings, the lock, and its pin, and tries the preset", () => {
    const home = mkdtempSync(join(tmpdir(), "lunamill-signed-out-"));
    const env = { ...process.env };
    delete env.GH_TOKEN;
    delete env.GITHUB_TOKEN;
    try {
      const r = spawnSync(
        "node",
        [join(import.meta.dirname, "..", "bin", "lunamill.js"), "update"],
        {
          encoding: "utf8",
          env: {
            ...env,
            GH_CONFIG_DIR: home,
            XDG_CACHE_HOME: home,
            GIT_CONFIG_GLOBAL: "/dev/null",
            GIT_CONFIG_NOSYSTEM: "1",
            GIT_TERMINAL_PROMPT: "0",
          },
        },
      );
      expect({ code: r.status, err: r.stderr }).toEqual({ code: 0, err: "" });
      expect(r.stdout).toMatch(
        /^\? lunamill-ai\/lunamill-config could not be read: .+\. To stop following it: lunamill preset remove lunamill-ai\/lunamill-config\n$/,
      );
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
