// Reading a preset's repository with git, against local repositories: the
// newest commit, one commit in the cache, the sign-in each owner's is read
// with, and what `lunamill update` and the check of a moved pin are built
// from.
import { generateKeyPairSync } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { load } from "js-yaml";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fileHash, pinsOf, PresetError } from "../src/preset.mts";
import {
  cachedCommit,
  commitDate,
  fetchCommit,
  FetchError,
  fileAt,
  gitEnv,
  lastGitLine,
  movePins,
  newestCommit,
  pinAt,
  pinFaults,
  pinFaultsSignedIn,
  presetDiffers,
  runGit,
  sameOwner,
  shippedText,
  type FetchDeps,
  type Git,
  whyUnread,
} from "../src/preset-fetch.mts";
import { POLLER_FILE } from "../src/workflow-files.mts";
import {
  ACME,
  CACHE,
  fetching,
  HOST,
  install,
  installAcme,
  NODE,
  own,
  publish,
  remoteOf,
  put,
  read,
  repo,
} from "./preset-fixture.ts";

let root = "";
afterEach(() => rmSync(root, { recursive: true, force: true }));

const REPO = "acme/lunamill-config";
const BASE = { "": { settings: "version: 1\n", agents: { a: "one\n" } } };

/** The fixture's reader, recording each call it makes to git. */
function recording(over: Partial<FetchDeps> = {}) {
  const calls: { args: string[]; cwd: string }[] = [];
  const git: Git = (args, o) => {
    calls.push({ args, cwd: o.cwd });
    return runGit(args, o);
  };
  return { d: { ...fetching(), git, ...over }, calls };
}

describe("the newest commit of a preset's repository", () => {
  it("is the default branch's, read with git ls-remote", () => {
    root = repo(own([]));
    publish(REPO, BASE);
    const newest = publish(REPO, {
      "": { settings: "version: 1\n", agents: { a: "two\n" } },
    });
    const { d, calls } = recording();
    expect(newestCommit(d, REPO)).toBe(newest);
    expect(
      calls.map((c) => c.args.slice(0, 1).concat(c.args.slice(2))),
    ).toEqual([["ls-remote", "HEAD"]]);
  });

  it("fails with git's own last line for a repository it cannot read", () => {
    root = repo(own([]));
    expect(() => newestCommit(fetching(), "acme/missing")).toThrow(FetchError);
    expect(() => newestCommit(fetching(), "acme/missing")).toThrow(
      /^fatal: Could not read from remote repository\.$/,
    );
  });

  it("fails for a repository with no commit", () => {
    root = repo(own([]));
    const d: FetchDeps = {
      ...fetching(),
      git: () => ({ status: 0, stdout: "", stderr: "" }),
    };
    expect(() => newestCommit(d, REPO)).toThrow(
      "it has no commit on a default branch",
    );
  });
});

describe("one commit of a preset's repository in the cache", () => {
  it("is downloaded with git init, a fetch of that commit alone, and a checkout, into presets/HOST/OWNER/NAME/COMMIT", () => {
    root = repo(own([]));
    const first = publish(REPO, {
      "": { settings: "version: 1\n", agents: { a: `${Math.random()}\n` } },
    });
    publish(REPO, BASE);
    const { d, calls } = recording();
    expect(cachedCommit(d, REPO, first)).toBeNull();
    const dir = fetchCommit(d, REPO, first);
    expect(dir).toBe(
      join(CACHE, "presets", HOST, "acme/lunamill-config", first),
    );
    expect(read(dir, "lunamill-preset.yaml")).toBe("version: 1\n");
    expect(calls.map((c) => c.args.filter((a) => !a.startsWith("/")))).toEqual([
      ["init", "--quiet"],
      ["fetch", "--quiet", "--depth", "1", first],
      ["checkout", "--quiet", "FETCH_HEAD"],
    ]);
    expect(cachedCommit(d, REPO, first)).toBe(dir);
  });

  it("is not downloaded again once the cache has it", () => {
    root = repo(own([]));
    const commit = publish(REPO, BASE);
    fetchCommit(fetching(), REPO, commit);
    const { d, calls } = recording();
    fetchCommit(d, REPO, commit);
    expect(calls).toEqual([]);
  });

  it("leaves nothing in the cache when the commit cannot be read", () => {
    root = repo(own([]));
    publish(REPO, BASE);
    const gone = "0123456789abcdef0123456789abcdef01234567";
    expect(() => fetchCommit(fetching(), REPO, gone)).toThrow(FetchError);
    expect(cachedCommit(fetching(), REPO, gone)).toBeNull();
    expect(
      existsSync(
        join(CACHE, "presets", HOST, REPO, `${gone}.${process.pid}.tmp`),
      ),
    ).toBe(false);
  });

  it("hands git nothing but a full commit ID", () => {
    root = repo(own([]));
    publish(REPO, BASE);
    const { d, calls } = recording();
    expect(() => fetchCommit(d, REPO, "--upload-pack=touch x")).toThrow(
      "--upload-pack=touch x is not a commit",
    );
    expect(calls).toEqual([]);
  });

  it("gives the commit's committer date", () => {
    root = repo(own([]));
    const commit = publish(REPO, BASE, "2026-11-20T23:30:00-05:00");
    expect(commitDate(fetching(), REPO, commit).toISOString()).toBe(
      "2026-11-21T04:30:00.000Z",
    );
  });
});

describe("the sign-in a preset's repository is read with", () => {
  const d = (env: Record<string, string | undefined>) => ({
    env,
    repository: "acme/billing",
    cache: "/home/sam/.cache/lunamill",
  });

  it("is the same owner's when the first part of its name is the repository's owner", () => {
    expect(sameOwner("acme/lunamill-config", "acme/billing")).toBe(true);
    expect(sameOwner("Acme/lunamill-config", "acme/billing")).toBe(true);
    expect(sameOwner("acme/platform/config", "acme/billing")).toBe(true);
    expect(sameOwner("foo/presets", "acme/billing")).toBe(false);
  });

  it("is the machine's own for the same owner, with nothing that waits on a person", () => {
    expect(
      gitEnv(
        d({ PATH: "/bin", HOME: "/home/sam", GIT_ASKPASS: "/usr/bin/ask" }),
        REPO,
      ),
    ).toEqual({
      PATH: "/bin",
      HOME: "/home/sam",
      GIT_TERMINAL_PROMPT: "0",
      GIT_ASKPASS: "",
      GCM_INTERACTIVE: "never",
      GIT_CEILING_DIRECTORIES: "/home/sam/.cache",
    });
  });

  it.each(["GH_TOKEN", "GITHUB_TOKEN"])(
    "is %s as the password for the same owner in a run, kept out of git's arguments",
    (name) => {
      const env = gitEnv(d({ PATH: "/bin", [name]: "s3cret" }), REPO);
      expect(env.GIT_CONFIG_COUNT).toBe("2");
      expect([env.GIT_CONFIG_KEY_0, env.GIT_CONFIG_VALUE_0]).toEqual([
        "credential.helper",
        "",
      ]);
      expect(env.GIT_CONFIG_KEY_1).toBe("credential.helper");
      expect(env.GIT_CONFIG_VALUE_1).toContain(
        'echo "password=$LUNAMILL_PRESET_TOKEN"',
      );
      expect(env.GIT_CONFIG_VALUE_1).not.toContain("s3cret");
      expect(env.LUNAMILL_PRESET_TOKEN).toBe("s3cret");
      expect(env.GIT_TERMINAL_PROMPT).toBe("0");
    },
  );

  it("is the code host's own sign-in for the same owner on a machine, where git's own may hold none", () => {
    const env = gitEnv(
      { ...d({ PATH: "/bin" }), signIn: () => "gho_machine" },
      REPO,
    );
    expect(env.LUNAMILL_PRESET_TOKEN).toBe("gho_machine");
    expect(env.GIT_CONFIG_VALUE_1).toContain(
      'echo "password=$LUNAMILL_PRESET_TOKEN"',
    );
  });

  it("takes the environment's token before the code host's sign-in, and asks for neither for another owner", () => {
    let asked = 0;
    const signIn = () => {
      asked += 1;
      return "gho_machine";
    };
    expect(
      gitEnv({ ...d({ GH_TOKEN: "s3cret" }), signIn }, REPO)
        .LUNAMILL_PRESET_TOKEN,
    ).toBe("s3cret");
    expect(
      gitEnv({ ...d({}), signIn }, "foo/presets").LUNAMILL_PRESET_TOKEN,
    ).toBeUndefined();
    expect(asked).toBe(0);
  });

  it("is the machine's own when the code host's tool is signed in as nobody", () => {
    const env = gitEnv({ ...d({ PATH: "/bin" }), signIn: () => null }, REPO);
    expect(env.LUNAMILL_PRESET_TOKEN).toBeUndefined();
    expect(env.GIT_CONFIG_COUNT).toBeUndefined();
  });

  it("adds the token's helper after settings the environment already gives git", () => {
    const env = gitEnv(
      d({
        GH_TOKEN: "s3cret",
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: "http.proxy",
        GIT_CONFIG_VALUE_0: "http://proxy",
      }),
      REPO,
    );
    expect(env.GIT_CONFIG_COUNT).toBe("3");
    expect(env.GIT_CONFIG_KEY_0).toBe("http.proxy");
    expect(env.GIT_CONFIG_KEY_2).toBe("credential.helper");
  });

  it("is none at all for another owner: no helper, no system or global settings, no prompt, and no token", () => {
    const env = gitEnv(
      d({
        PATH: "/bin",
        GH_TOKEN: "s3cret",
        GIT_ASKPASS: "/usr/bin/ask",
        SSH_ASKPASS: "/usr/bin/ask",
      }),
      "foo/presets",
    );
    expect(env).toEqual({
      PATH: "/bin",
      GH_TOKEN: "s3cret",
      SSH_ASKPASS: "/usr/bin/ask",
      GIT_TERMINAL_PROMPT: "0",
      GIT_ASKPASS: "",
      GCM_INTERACTIVE: "never",
      GIT_CEILING_DIRECTORIES: "/home/sam/.cache",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: devNull,
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "credential.helper",
      GIT_CONFIG_VALUE_0: "",
    });
  });

  it("reaches git on every call", () => {
    root = repo(own([]));
    const commit = publish("foo/presets", BASE);
    const seen: (string | undefined)[] = [];
    const d: FetchDeps = {
      ...fetching(),
      git: (args, o) => {
        seen.push(o.env.GIT_CONFIG_GLOBAL, o.env.GIT_TERMINAL_PROMPT);
        return runGit(args, o);
      },
    };
    newestCommit(d, "foo/presets");
    rmSync(join(CACHE, "presets", HOST, "foo"), {
      recursive: true,
      force: true,
    });
    fetchCommit(d, "foo/presets", commit);
    commitDate(d, "foo/presets", commit);
    expect(seen).toEqual(Array(5).fill([devNull, "0"]).flat());
  });
});

describe("git's last line", () => {
  it("is its last fatal line, or its last line when it has none", () => {
    expect(
      lastGitLine(
        "remote: Repository not found.\nfatal: repository 'https://github.com/acme/x.git/' not found\n\nhint: check it\n",
      ),
    ).toBe("fatal: repository 'https://github.com/acme/x.git/' not found");
    expect(lastGitLine("error: one\nerror: two\n")).toBe("error: two");
    expect(lastGitLine("")).toBe("");
  });
});

describe("a preset at one commit", () => {
  const TWO = {
    "": {
      settings: "version: 1\npr-review:\n  rounds: 3\n",
      agents: { a: "one\n" },
      skills: { tidy: "tidy\n" },
    },
    node: { settings: "version: 1\n", agents: { n: "node\n" } },
  };

  it("is its settings without the version, and a hash of each agent and skill by its path in a repository that follows it", () => {
    root = repo(own([]));
    const commit = publish(REPO, TWO);
    expect(pinAt(fetching(), ACME, commit, load)).toEqual({
      name: ACME,
      commit,
      poller: false,
      settings: { "pr-review": { rounds: 3 } },
      files: {
        ".claude/agents/a.md": fileHash("one\n"),
        ".claude/skills/tidy/SKILL.md": fileHash("tidy\n"),
      },
    });
    expect(pinAt(fetching(), NODE, commit, load).files).toEqual({
      ".claude/agents/n.md": fileHash("node\n"),
    });
  });

  it.each<[string, string, unknown]>([
    [
      "a board",
      "version: 1\ntickets:\n  board: 7\n  columns:\n    ready: Go\n  labels:\n    lunamill: robots\nbuilds:\n  max-per-hour: 5\n",
      {
        board: 7,
        ready: "Go",
        label: "robots",
        "max-per-hour": 5,
        "poll-minutes": 5,
      },
    ],
    [
      "neither a board nor a Ready column",
      "version: 1\n",
      { label: "lunamill", "max-per-hour": 20, "poll-minutes": 5 },
    ],
    ["a value that is not valid", "version: 1\nbuilds: 3\n", undefined],
  ])(
    "records what the poller reads for a preset in a folder, from a root preset with %s, and nothing for the root's own",
    (_, settings, reads) => {
      root = repo(own([]));
      const commit = publish(REPO, {
        "": {
          settings,
          others: { [POLLER_FILE]: "name: Lunamill poller\n" },
        },
        node: { settings: "version: 1\nbuilds:\n  poll-minutes: 30\n" },
      });
      const at = (name: string) =>
        pinAt(fetching(), name, commit, load, { valid: false });
      expect(at(NODE).pollerReads).toEqual(reads);
      expect(at(ACME)).not.toHaveProperty("pollerReads");
    },
  );

  it("pins a preset in a folder whose root preset is not YAML, recording nothing of what the poller reads", () => {
    root = repo(own([]));
    const commit = publish(REPO, {
      "": {
        settings: "version: [\n",
        others: { [POLLER_FILE]: "name: Lunamill poller\n" },
      },
      node: { settings: "version: 1\n" },
    });
    expect(pinAt(fetching(), NODE, commit, load)).not.toHaveProperty(
      "pollerReads",
    );
  });

  it("says whether the commit's repository holds an organization's poller, for a preset in any folder of it", () => {
    root = repo(own([]));
    const commit = publish(REPO, {
      "": {
        settings: "version: 1\n",
        others: {
          ".github/workflows/lunamill-poller.yml": "name: Factory poller\n",
        },
      },
      node: { settings: "version: 1\n" },
    });
    expect(pinAt(fetching(), ACME, commit, load).poller).toBe(true);
    expect(pinAt(fetching(), NODE, commit, load).poller).toBe(true);
    const without = publish(REPO, {
      node: {
        settings: "version: 1\n",
        others: {
          ".github/workflows/lunamill-poller.yml": "name: Factory poller\n",
        },
      },
    });
    expect(pinAt(fetching(), NODE, without, load).poller).toBe(false);
  });

  it("says where it looked when the commit holds no preset file", () => {
    root = repo(own([]));
    const commit = publish(REPO, { node: { settings: "version: 1\n" } });
    expect(() => pinAt(fetching(), ACME, commit, load)).toThrow(
      new PresetError(`${ACME}: no lunamill-preset.yaml in ${REPO}`),
    );
    expect(() => pinAt(fetching(), `${REPO}//go`, commit, load)).toThrow(
      new PresetError(`${REPO}//go: no go/lunamill-preset.yaml in ${REPO}`),
    );
  });

  it("refuses a preset file a preset can't be, naming the key", () => {
    root = repo(own([]));
    const commit = publish(REPO, {
      "": { settings: "version: 1\nrules:\n  small-change-lnes: 3\n" },
    });
    expect(() => pinAt(fetching(), ACME, commit, load)).toThrow(
      `${ACME}: rules.small-change-lnes: unknown key`,
    );
  });

  it("gives a shipped file's text only while it is what the pin records", () => {
    root = repo(own([]));
    const commit = publish(REPO, TWO);
    const node = pinAt(fetching(), NODE, commit, load);
    expect(shippedText(fetching(), node, ".claude/agents/n.md")).toBe("node\n");
    expect(shippedText(fetching(), node, ".claude/agents/other.md")).toBeNull();
    expect(
      shippedText(
        fetching(),
        { ...node, files: { ".claude/agents/n.md": fileHash("edited\n") } },
        ".claude/agents/n.md",
      ),
    ).toBeNull();
    expect(
      shippedText(
        fetching(),
        { ...node, commit: "0123456789abcdef0123456789abcdef01234567" },
        ".claude/agents/n.md",
      ),
    ).toBeNull();
  });
});

describe("whether a preset's own files differ between two commits", () => {
  const at = (presets: Parameters<typeof publish>[1]) => publish(REPO, presets);

  it("is true when its preset file, an agent, or a skill changed, and false for the same commit", () => {
    root = repo(own([]));
    const first = at(BASE);
    const settings = at({
      "": { settings: "version: 1\nspecs: none\n", agents: { a: "one\n" } },
    });
    const agent = at({
      "": { settings: "version: 1\nspecs: none\n", agents: { a: "two\n" } },
    });
    const skill = at({
      "": {
        settings: "version: 1\nspecs: none\n",
        agents: { a: "two\n" },
        skills: { tidy: "tidy\n" },
      },
    });
    const d = fetching();
    expect(presetDiffers(d, ACME, first, settings, load)).toBe(true);
    expect(presetDiffers(d, ACME, settings, agent, load)).toBe(true);
    expect(presetDiffers(d, ACME, agent, skill, load)).toBe(true);
    expect(presetDiffers(d, ACME, first, first, load)).toBe(false);
  });

  it("is false when only another folder of the repository changed", () => {
    root = repo(own([]));
    const first = at({ ...BASE, go: { settings: "version: 1\n" } });
    const second = at({
      ...BASE,
      go: { settings: "version: 1\nspecs: none\n", agents: { g: "go\n" } },
    });
    expect(presetDiffers(fetching(), ACME, first, second, load)).toBe(false);
    expect(presetDiffers(fetching(), `${REPO}//go`, first, second, load)).toBe(
      true,
    );
  });

  it.each<[boolean, string, string]>([
    [true, "the poller's board", "tickets:\n  board: 9\n"],
    [false, "a key the poller never reads", "specs: none\n"],
  ])(
    "is %s for a preset in a folder when the root preset beside the poller changed %s",
    (differs, _, changed) => {
      root = repo(own([]));
      const others = { [POLLER_FILE]: "name: Lunamill poller\n" };
      const node = { settings: "version: 1\n" };
      const first = at({ "": { settings: "version: 1\n", others }, node });
      const second = at({
        "": { settings: `version: 1\n${changed}`, others },
        node,
      });
      expect(presetDiffers(fetching(), NODE, first, second, load)).toBe(
        differs,
      );
    },
  );

  it("downloads a commit the cache lacks", () => {
    root = repo(own([]));
    const first = at({
      "": { settings: "version: 1\n", agents: { a: `${Math.random()}\n` } },
    });
    const second = at(BASE);
    expect(cachedCommit(fetching(), REPO, first)).toBeNull();
    expect(presetDiffers(fetching(), ACME, first, second, load)).toBe(true);
    expect(cachedCommit(fetching(), REPO, first)).not.toBeNull();
  });
});

describe("moving a preset's pin in the lock", () => {
  it("records the commit, its settings, and its hashes, and leaves every other part of the lock", async () => {
    root = repo(own([ACME, NODE]));
    install(root, REPO, {
      ...BASE,
      node: { settings: "version: 1\n" },
    });
    const before = read(root, ".lunamill/config.lock")!;
    put(
      root,
      ".lunamill/config.lock",
      `version: 1.2.3\n${before}files:\n  - a\n`,
    );
    const next = publish(REPO, {
      "": {
        settings: "version: 1\npr-review:\n  rounds: 4\n",
        agents: { a: "two\n" },
      },
      node: { settings: "version: 1\n" },
    });
    const [moved] = await movePins(
      root,
      [{ name: ACME, commit: next }],
      fetching(),
    );
    expect(moved).toEqual({
      name: ACME,
      commit: next,
      poller: false,
      settings: { "pr-review": { rounds: 4 } },
      files: { ".claude/agents/a.md": fileHash("two\n") },
    });
    const text = read(root, ".lunamill/config.lock")!;
    const pins = pinsOf(text, load);
    expect(pins.map((p) => p.name)).toEqual([ACME, NODE]);
    expect(pins[0]).toEqual(moved);
    expect(pins[1]!.commit).not.toBe(next);
    expect(text.startsWith("version: 1.2.3\npresets:\n")).toBe(true);
    expect(text.endsWith("files:\n  - a\n")).toBe(true);
  });

  it("adds the pin to a lock that has none for the preset, and to no lock at all", async () => {
    root = repo(own([ACME]));
    const commit = publish(REPO, BASE);
    await movePins(root, [{ name: ACME, commit }], fetching());
    expect(pinsOf(read(root, ".lunamill/config.lock"), load)).toEqual([
      pinAt(fetching(), ACME, commit, load),
    ]);
  });

  it("leaves the lock as it was when one of several is not valid", async () => {
    root = repo(own([ACME, NODE]));
    install(root, REPO, { ...BASE, node: { settings: "version: 1\n" } });
    const before = read(root, ".lunamill/config.lock");
    const commit = publish(REPO, {
      "": { settings: "version: 1\npr-review:\n  rounds: 4\n" },
      node: { settings: "version: 1\npr-review:\n  rounds: zero\n" },
    });
    await expect(
      movePins(
        root,
        [
          { name: ACME, commit },
          { name: NODE, commit },
        ],
        fetching(),
      ),
    ).rejects.toThrow(
      new PresetError(
        `${NODE}: pr-review.rounds: must be a whole number above zero`,
      ),
    );
    expect(read(root, ".lunamill/config.lock")).toBe(before);
  });
});

describe("what is wrong with a lock's pins beside the base lock's", () => {
  const LOCK = ".lunamill/config.lock";
  const setUp = () => {
    root = repo(own([ACME]));
    install(root, REPO, BASE);
    return pinsOf(read(root, LOCK), load);
  };

  it("is nothing for a moved pin that holds what its commit holds, though a value there is not valid", () => {
    const pins = setUp();
    const commit = publish(REPO, {
      "": { settings: "version: 1\npr-review:\n  rounds: zero\n" },
    });
    const moved = {
      name: ACME,
      commit,
      poller: false,
      settings: { "pr-review": { rounds: "zero" } },
      files: {},
    };
    expect(pinFaults(fetching(), [moved], pins, load)).toEqual([]);
  });

  it("is nothing for a pin the base has as it is, and reads no repository for it", () => {
    const pins = setUp();
    const { d, calls } = recording();
    expect(pinFaults(d, pins, pins, load)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it("is nothing for a new or moved pin that holds what its commit holds", () => {
    const pins = setUp();
    expect(pinFaults(fetching(), pins, [], load)).toEqual([]);
    expect(
      pinFaults(
        fetching(),
        pins,
        [{ ...pins[0]!, commit: "0".repeat(40) }],
        load,
      ),
    ).toEqual([]);
  });

  it.each([
    ["settings", { settings: { "pr-review": { rounds: 9 } } }],
    ["hashes", { files: { ".claude/agents/a.md": fileHash("mine\n") } }],
    ["poller's record", { poller: true }],
  ])(
    "names a new pin whose %s are not what its commit holds",
    (_what, change) => {
      const [pinned] = setUp();
      expect(
        pinFaults(fetching(), [{ ...pinned!, ...change }], [], load),
      ).toEqual([
        `.lunamill/config.lock: ${ACME} at ${pinned!.commit.slice(0, 7)} does not match what that commit holds. Run: lunamill update`,
      ]);
    },
  );

  it("names a new pin whose record of what the poller reads is not what its commit holds", () => {
    root = repo(own([]));
    const commit = publish(REPO, {
      "": {
        settings: "version: 1\ntickets:\n  board: 7\n",
        others: { [POLLER_FILE]: "name: Lunamill poller\n" },
      },
      node: { settings: "version: 1\n" },
    });
    const pinned = pinAt(fetching(), NODE, commit, load);
    expect(pinFaults(fetching(), [pinned], [], load)).toEqual([]);
    const changed = {
      ...pinned,
      pollerReads: { ...pinned.pollerReads!, board: 9 },
    };
    expect(pinFaults(fetching(), [changed], [], load)).toEqual([
      `.lunamill/config.lock: ${NODE} at ${commit.slice(0, 7)} does not match what that commit holds. Run: lunamill update`,
    ]);
  });

  it("passes a new pin an earlier release wrote, with no record of what the poller reads", () => {
    root = repo(own([]));
    const commit = publish(REPO, {
      "": {
        settings: "version: 1\n",
        others: { [POLLER_FILE]: "name: Lunamill poller\n" },
      },
      node: { settings: "version: 1\n" },
    });
    const { pollerReads, ...pinned } = pinAt(fetching(), NODE, commit, load);
    expect(pollerReads).toBeDefined();
    expect(pinFaults(fetching(), [pinned], [], load)).toEqual([]);
  });

  it("names a pin whose commit holds no such preset", () => {
    const [pinned] = setUp();
    expect(
      pinFaults(fetching(), [{ ...pinned!, name: `${REPO}//go` }], [], load),
    ).toEqual([
      `.lunamill/config.lock: ${REPO}//go at ${pinned!.commit.slice(0, 7)} does not match what that commit holds. Run: lunamill update`,
    ]);
  });

  it.each([
    ["settings", { settings: { "pr-review": { rounds: 9 } } }],
    ["hashes", { files: { ".claude/agents/a.md": fileHash("mine\n") } }],
    ["poller's record", { poller: true }],
  ])(
    "names a pin whose %s changed while its commit did not",
    (_what, change) => {
      const pins = setUp();
      expect(
        pinFaults(fetching(), [{ ...pins[0]!, ...change }], pins, load),
      ).toEqual([
        `.lunamill/config.lock: the config or files recorded for ${ACME} changed, and its commit did not. Restore the lock from the default branch, then run: lunamill sync`,
      ]);
    },
  );

  it("says so when a moved pin's commit cannot be read", () => {
    const [pinned] = setUp();
    const gone = "0123456789abcdef0123456789abcdef01234567";
    const faults = pinFaults(
      fetching(),
      [{ ...pinned!, commit: gone }],
      [pinned!],
      load,
    );
    expect(faults).toHaveLength(1);
    expect(faults[0]).toMatch(
      /^\.lunamill\/config\.lock: acme\/lunamill-config at 0123456 could not be read to check it: fatal: /,
    );
  });

  it("hands a pin whose commit cannot be read to a caller that takes it, and is nothing for it", () => {
    const [pinned] = setUp();
    const gone = {
      ...pinned!,
      commit: "0123456789abcdef".repeat(3).slice(0, 40),
    };
    const unread: string[] = [];
    expect(
      pinFaults(fetching(), [gone], [pinned!], load, (pin) =>
        unread.push(`${pin.name} ${pin.commit}`),
      ),
    ).toEqual([]);
    expect(unread).toEqual([`${ACME} ${gone.commit}`]);
  });

  it("still names a pin it can read that does not hold what its commit holds, and hands over none", () => {
    const [pinned] = setUp();
    const unread: string[] = [];
    expect(
      pinFaults(
        fetching(),
        [
          { ...pinned!, settings: { "pr-review": { rounds: 9 } } },
          { ...pinned!, name: `${REPO}//go` },
        ],
        [],
        load,
        (pin) => unread.push(pin.name),
      ),
    ).toHaveLength(2);
    expect(unread).toEqual([]);
  });
});

describe("the check of a lock's pins, under a token made for each preset's repository", () => {
  const LOCK = ".lunamill/config.lock";
  const caches: string[] = [];
  afterEach(() => {
    for (const c of caches.splice(0))
      rmSync(c, { recursive: true, force: true });
  });
  /** A reader that records the token each git call signs in with, and a
   * maker that records each repository a token is asked for. */
  const reading = (repository = "acme/billing", fails = new Set<string>()) => {
    const signedIn: (string | undefined)[] = [];
    const asked: string[] = [];
    const git: Git = (args, o) => {
      signedIn.push(o.env.LUNAMILL_PRESET_TOKEN);
      return runGit(args, o);
    };
    const tokenOf = async (repo: string) => {
      asked.push(repo);
      if (fails.has(repo))
        throw new Error(
          `Lunamill's app for acme is not installed on ${repo}. An owner of acme adds it: https://github.com/organizations/acme/settings/installations`,
        );
      return `ghs_${repo.split("/")[1]}`;
    };
    // A cache of its own, so the check downloads what an earlier read left.
    const cache = mkdtempSync(join(tmpdir(), "preset-cache-"));
    caches.push(cache);
    const d = {
      ...fetching(repository, { PATH: process.env.PATH, GH_TOKEN: "ghp_run" }),
      git,
      cache,
    };
    return { d, signedIn, asked, tokenOf };
  };

  const acmeLock = () => {
    root = repo(own([]));
    installAcme(root);
    return pinsOf(read(root, LOCK), load);
  };

  it("reads a new pin of the same owner with its repository's own token, before the run's", async () => {
    const pins = acmeLock();
    const r = reading();
    expect(await pinFaultsSignedIn(r.d, pins, [], load, r.tokenOf)).toEqual([]);
    expect(r.signedIn).not.toEqual([]);
    expect(new Set(r.signedIn)).toEqual(new Set(["ghs_lunamill-config"]));
  });

  it("asks for one token for several presets of one repository", async () => {
    const pins = acmeLock();
    expect(pins.map((p) => p.name)).toEqual([ACME, NODE]);
    const r = reading();
    await pinFaultsSignedIn(r.d, pins, [], load, r.tokenOf);
    expect(r.asked).toEqual([REPO]);
  });

  it("asks for a token for a moved pin", async () => {
    root = repo(own([ACME]));
    install(root, REPO, BASE);
    const pins = pinsOf(read(root, LOCK), load);
    const r = reading();
    const base = [{ ...pins[0]!, commit: "0".repeat(40) }];
    expect(await pinFaultsSignedIn(r.d, pins, base, load, r.tokenOf)).toEqual(
      [],
    );
    expect(r.asked).toEqual([REPO]);
  });

  it("asks for no token for a pin the base has as it is", async () => {
    root = repo(own([ACME]));
    install(root, REPO, BASE);
    const pins = pinsOf(read(root, LOCK), load);
    const r = reading();
    expect(await pinFaultsSignedIn(r.d, pins, pins, load, r.tokenOf)).toEqual(
      [],
    );
    expect(r.asked).toEqual([]);
  });

  it("asks the organization's App, by default, for a token that can only read that repository", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if (String(url).endsWith("/access_tokens")) {
        bodies.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ token: "ghs_app" }));
      }
      return new Response(JSON.stringify({ id: 7 }));
    });
    try {
      const pins = acmeLock();
      const r = reading();
      r.d.env = {
        ...r.d.env,
        LUNAMILL_APP_CLIENT_ID: "Iv23p",
        LUNAMILL_APP_PRIVATE_KEY: privateKey.export({
          type: "pkcs1",
          format: "pem",
        }) as string,
      };
      expect(await pinFaultsSignedIn(r.d, pins, [], load)).toEqual([]);
      expect(bodies).toEqual([
        {
          repositories: ["lunamill-config"],
          permissions: { contents: "read" },
        },
      ]);
      expect(new Set(r.signedIn)).toEqual(new Set(["ghs_app"]));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("asks for no token for another owner's preset", async () => {
    root = repo(own([ACME]));
    install(root, REPO, BASE);
    const pins = pinsOf(read(root, LOCK), load);
    const r = reading("other/billing");
    expect(await pinFaultsSignedIn(r.d, pins, [], load, r.tokenOf)).toEqual([]);
    expect(r.asked).toEqual([]);
    expect(new Set(r.signedIn)).toEqual(new Set([undefined]));
  });

  it("is the run's own sign-in where no token is made", async () => {
    root = repo(own([ACME]));
    install(root, REPO, BASE);
    const pins = pinsOf(read(root, LOCK), load);
    const r = reading();
    expect(
      await pinFaultsSignedIn(r.d, pins, [], load, async () => null),
    ).toEqual([]);
    expect(new Set(r.signedIn)).toEqual(new Set(["ghp_run"]));
  });

  it("names a preset whose token could not be made, reads nothing of it, and still checks the others", async () => {
    root = repo(own([]));
    install(root, REPO, BASE);
    const second = publish("acme/second", BASE);
    const pins = [
      ...pinsOf(read(root, LOCK), load),
      {
        ...pinAt(fetching(), "acme/second", second, load),
        settings: { "pr-review": { rounds: 9 } },
      },
    ];
    const r = reading("acme/billing", new Set([REPO]));
    expect(await pinFaultsSignedIn(r.d, pins, [], load, r.tokenOf)).toEqual([
      `${LOCK}: ${REPO} at ${pins[0]!.commit.slice(0, 7)} could not be read to check it: Lunamill's app for acme is not installed on ${REPO}. An owner of acme adds it: https://github.com/organizations/acme/settings/installations`,
      `${LOCK}: acme/second at ${second.slice(0, 7)} does not match what that commit holds. Run: lunamill update`,
    ]);
    expect(r.asked).toEqual([REPO, "acme/second"]);
    expect(new Set(r.signedIn)).toEqual(new Set(["ghs_second"]));
  });
});

describe("why a preset's repository could not be read, for lunamill update", () => {
  const git = new FetchError("fatal: Could not read from remote repository.");

  it("is git's last line, without its period, for a repository of the same owner", () => {
    expect(whyUnread(git, "acme/lunamill-config", "acme/web")).toBe(
      "fatal: Could not read from remote repository",
    );
  });

  it("is not found, or private, for another owner's, which is read with no sign-in", () => {
    expect(whyUnread(git, "foo/old-presets", "acme/web")).toBe(
      "not found, or private",
    );
  });
});

describe("a file at a revision of the repository", () => {
  it("is its text at that commit, and null where the commit has none", () => {
    const commit = publish("acme/base-lock", {
      "": { settings: "version: 1\n" },
    });
    const dir = remoteOf("acme/base-lock");
    expect(fileAt(dir, commit, "lunamill-preset.yaml")).toBe("version: 1\n");
    expect(fileAt(dir, commit, ".lunamill/config.lock")).toBeNull();
  });
});
