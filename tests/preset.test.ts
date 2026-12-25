// Presets combined with lunamill's defaults and the repository's own
// settings, the refusals, explain's marks, and reading the settings from
// the lock.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  defaultDeps,
  LUNAMILL_POLICY,
  loadSettings,
  main as config,
  pluginsOf,
  type Deps,
  type Settings,
} from "../src/config.mts";
import {
  combine,
  lockedVersion,
  OWN,
  parseName,
  PresetNameError,
  settingsHash,
  shippedFrom,
  staleReason,
  type StaleDeps,
} from "../src/preset.mts";
import {
  ACME,
  deps,
  install,
  installAcme,
  ACME_SETTINGS,
  NODE_SETTINGS,
  lockPin,
  NODE,
  own,
  put,
  repo,
  resolveAt,
  yaml,
} from "./preset-fixture.ts";
import { CODE_HOST_YAML } from "./settings-fixture";
import { presetBranchNameAt, presetSpecsAt } from "../src/init.mts";
import { into } from "./printed";

let root = "";
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** A repository with the docs' two presets, listing `presets`. */
const acme = (presets = [ACME, NODE], body: string[] = []) => {
  root = repo(own(presets, body));
  installAcme(root);
  return root;
};

/** What `lunamill config explain` prints, read from the files. */
const explain = async () => {
  const r = deps(root);
  const code = await config(["explain"], r.d);
  return { code, out: r.out, err: r.err };
};

const lineOf = (lines: string[], start: string) =>
  lines.find((l) => l.trimStart().startsWith(start))?.trim();

describe("combining presets", () => {
  it("applies the defaults, then each preset in the order listed, then .lunamill/config.yaml", async () => {
    acme([ACME, NODE], ["pr-review:", "  rounds: 5"]);
    const { settings } = await resolveAt(root);
    expect(settings.rules.smallChangeLines).toBe(30);
    expect(settings.prReview.rounds).toBe(5);
    expect(settings.cloud.maxMinutes.build).toBe(230);
  });

  it("takes the later preset's single value, or the earlier one a choice names", async () => {
    acme();
    expect((await resolveAt(root)).settings.rules.smallChangeLines).toBe(30);
    put(
      root,
      ".lunamill/choices.yaml",
      `rules.small-change-lines: "${ACME}"\n`,
    );
    expect((await resolveAt(root)).settings.rules.smallChangeLines).toBe(40);
  });

  it("takes .lunamill/config.yaml's value over every preset's, whatever is chosen", async () => {
    acme([ACME, NODE], ["rules:", "  small-change-lines: 50"]);
    put(
      root,
      ".lunamill/choices.yaml",
      `rules.small-change-lines: "${ACME}"\n`,
    );
    expect((await resolveAt(root)).settings.rules.smallChangeLines).toBe(50);
  });

  it("takes one layer's whole list of commands", async () => {
    acme();
    install(root, "acme/more", {
      "": {
        settings: "version: 1\ncommands:\n  gate: [npm run lint, npm test]\n",
      },
    });
    put(root, ".lunamill/config.yaml", own([NODE, "acme/more"]));
    expect(
      (await resolveAt(root)).settings.commands.gate.map((c) => c.run),
    ).toEqual(["npm run lint", "npm test"]);
    put(root, ".lunamill/choices.yaml", `commands.gate: "${NODE}"\n`);
    expect(
      (await resolveAt(root)).settings.commands.gate.map((c) => c.run),
    ).toEqual(["npm test"]);
  });

  it("adds up every layer's plugins in layer order, a plugin named twice taken whole from one layer", async () => {
    acme(
      [ACME, NODE],
      [
        "plugins:",
        "  build:",
        "    reviewers:",
        "      - agent: acme-security-reviewer",
        "        files: [lib/**]",
        "      - agent: own-reviewer",
        "        files: [docs/**]",
      ],
    );
    put(root, ".claude/agents/own-reviewer.md", "own\n");
    const reviewers = (await resolveAt(root)).settings.plugins.filter(
      (p) => p.role === "reviewer",
    );
    expect(reviewers.map((p) => [p.name, p.files])).toEqual([
      ["acme-security-reviewer", ["lib/**"]],
      ["node-deps-reviewer", ["package.json"]],
      ["own-reviewer", ["docs/**"]],
    ]);
  });

  it("leaves out a plugin .lunamill/config.yaml marks off, so lunamill plugins does not list it", async () => {
    acme(
      [ACME, NODE],
      [
        "plugins:",
        "  build:",
        "    reviewers:",
        "      - agent: acme-security-reviewer",
        "        off: true",
      ],
    );
    const r = deps(root);
    expect(await config(["plugins", "reviewer"], r.d)).toBe(0);
    expect(r.out).toEqual(["agent node-deps-reviewer reviewer package.json"]);
  });

  it("gives a role that off leaves empty no built-in plugin", async () => {
    root = repo(
      own(
        [ACME],
        [
          "plugins:",
          "  test:",
          "    reviewers:",
          "      - agent: acme-tester",
          "        off: true",
        ],
      ),
    );
    install(root, ACME, {
      "": {
        settings:
          "version: 1\nplugins:\n  test:\n    reviewers:\n      - agent: acme-tester\n",
        agents: { "acme-tester": "t\n" },
      },
    });
    const r = await resolveAt(root);
    expect(
      pluginsOf(r.settings, r.exists).filter((p) => p.role === "test-reviewer"),
    ).toEqual([]);
  });

  it("adds up every layer's list of values, each once, in layer order", async () => {
    acme(
      [ACME, NODE],
      ["merge:", "  automatic:", "    deny: [node, package-lock.json]"],
    );
    expect((await resolveAt(root)).settings.merge.automatic.deny).toEqual([
      "package-lock.json",
      "node",
    ]);
  });

  it.each<[string[], { enabled: boolean; rounds: number }]>([
    [[], { enabled: true, rounds: 2 }],
    [["pr-review: false"], { enabled: false, rounds: 2 }],
    [["pr-review:", "  rounds: 3"], { enabled: true, rounds: 3 }],
    [["pr-review:", "  enabled: false"], { enabled: false, rounds: 2 }],
  ])(
    "combines a preset's pr-review: true with the repository's %j key by key",
    async (body, prReview) => {
      root = repo(own([ACME, NODE], body));
      installAcme(
        root,
        ACME_SETTINGS.replace("pr-review:\n  rounds: 2\n", ""),
        NODE_SETTINGS.replace("pr-review:\n  rounds: 3\n", "pr-review: true\n"),
      );
      expect((await resolveAt(root)).settings.prReview).toEqual(prReview);
    },
  );

  it.each([
    ["on", ["telemetry: true"], true, "skills"],
    ["on", ["telemetry:", "  enabled: true"], true, "skills"],
    ["off", ["telemetry:", "  detail: stages"], false, "stages"],
    ["off", [], false, "skills"],
  ] as const)(
    "leaves telemetry %s under a preset's telemetry: false and the repository's %j",
    async (_, body, enabled, detail) => {
      root = repo(own([ACME, NODE], [...body]));
      installAcme(root, `${ACME_SETTINGS}telemetry: false\n`);
      expect((await resolveAt(root)).settings.telemetry).toEqual({
        enabled,
        detail,
      });
    },
  );

  it("adds up every layer's cloud.allowed-hosts, each once", async () => {
    root = repo(
      own([ACME], ["cloud:", "  allowed-hosts: [own.example, shared.example]"]),
    );
    installAcme(
      root,
      "version: 1\ncloud:\n  allowed-hosts: [acme.example, shared.example]\n",
    );
    expect((await resolveAt(root)).settings.cloud.allowedHosts).toEqual([
      "acme.example",
      "shared.example",
      "own.example",
    ]);
  });

  it("takes a later layer's whole block when it names a different type", async () => {
    root = repo(own([ACME], ["specs: none"]));
    install(root, ACME, {
      "": {
        settings:
          "version: 1\nspecs:\n  type: openspec\n  check: openspec validate\n",
      },
    });
    const { settings } = await resolveAt(root);
    expect(settings.specs).toBe("none");
    expect(settings.specCheck).toBeNull();
  });

  it("applies the keys two layers set of one block, each chosen as a single value is", async () => {
    root = repo(
      own([ACME, NODE], ["cloud:", "  max-minutes:", "    conflicts: 70"]),
    );
    installAcme(
      root,
      "version: 1\ncloud:\n  max-minutes:\n    build: 100\n    review: 20\n",
      "version: 1\ncloud:\n  max-minutes:\n    review: 30\n",
    );
    expect((await resolveAt(root)).settings.cloud.maxMinutes).toEqual({
      build: 100,
      conflicts: 70,
      review: 30,
      dependencies: 50,
    });
  });
});

describe("the agents and skills presets ship", () => {
  const two = () => {
    root = repo(own([ACME, "other/preset"]));
    install(root, ACME, {
      "": { settings: "version: 1\n", agents: { shared: "acme\n" } },
    });
    install(root, "other/preset", {
      "": {
        settings: "version: 1\n",
        agents: { shared: "other\n" },
        skills: { tidy: "tidy\n" },
      },
    });
  };

  it("writes the later preset's file of a name two ship, or the one a choice names", async () => {
    two();
    let files = (await resolveAt(root)).resolution.files;
    expect(files.get(".claude/agents/shared.md")?.from).toBe("other/preset");
    expect(files.get(".claude/skills/tidy/SKILL.md")?.from).toBe(
      "other/preset",
    );
    put(
      root,
      ".lunamill/choices.yaml",
      `.claude/agents/shared.md: "${ACME}"\n`,
    );
    files = (await resolveAt(root)).resolution.files;
    expect(files.get(".claude/agents/shared.md")?.from).toBe(ACME);
  });

  it("counts a plugin's file a preset ships as present before any sync", async () => {
    acme();
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(0);
    expect(r.err.filter((l) => !l.includes("matches no file"))).toEqual([]);
  });
});

describe("a name under presets", () => {
  it.each([
    ["acme/lunamill-config", "acme/lunamill-config", ""],
    ["acme/lunamill-config//node", "acme/lunamill-config", "node"],
    [
      "acme/lunamill-config//stacks/node",
      "acme/lunamill-config",
      "stacks/node",
    ],
    [
      "acme/platform/lunamill-config//go",
      "acme/platform/lunamill-config",
      "go",
    ],
  ])("%s is the repository %s and the folder %j", (name, repo, folder) => {
    expect(parseName(name)).toEqual({ repo, folder });
  });

  it("is told it is an npm package when it starts with @", () => {
    expect(() => parseName("@acme/factory-preset")).toThrow(
      new PresetNameError(
        'presets: "@acme/factory-preset" is an npm package, and a preset now comes from a repository. Name the repository, such as acme/lunamill-config.',
      ),
    );
  });

  it.each([
    "lunamill-config",
    "acme/",
    "/lunamill-config",
    "acme/lunamill-config//",
    "acme/lunamill-config/node//",
    "acme/../lunamill-config",
    "acme/lunamill-config//../node",
    "acme/lunamill config",
    "https://github.com/acme/lunamill-config",
  ])("is refused as %j, which names no repository", (name) => {
    expect(() => parseName(name)).toThrow(
      new PresetNameError(
        `presets: ${JSON.stringify(name)} is not a preset's name. Write its repository, as OWNER/NAME or OWNER/NAME//FOLDER`,
      ),
    );
  });

  it.each([
    [
      '"@acme/factory-preset"',
      'presets: "@acme/factory-preset" is an npm package, and a preset now comes from a repository. Name the repository, such as acme/lunamill-config.',
    ],
    [
      "lunamill-config",
      'presets: "lunamill-config" is not a preset\'s name. Write its repository, as OWNER/NAME or OWNER/NAME//FOLDER',
    ],
  ])("stops config check when it is %s", async (name, message) => {
    root = repo(own([name]));
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(1);
    expect(r.err).toEqual([message]);
  });

  it("stops config check, naming preset add, when the lock does not pin it", async () => {
    root = repo(own([ACME, NODE]));
    install(root, ACME, { "": { settings: "version: 1\n" } });
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(1);
    expect(r.err).toEqual([
      `presets: ${NODE} is not pinned yet. Run: lunamill preset add ${NODE}`,
    ]);
  });
});

describe("what a preset can't do", () => {
  /** A lock that pins the preset with these settings, as no command
   * writes it: `preset add` refuses the same file before it pins it. */
  const refused = async (
    settings: Record<string, unknown>,
    expected: string,
    files: Record<string, string> = {},
  ) => {
    root = repo(own([ACME]));
    lockPin(root, {
      name: ACME,
      commit: "1".repeat(40),
      poller: false,
      settings,
      files,
    });
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(1);
    expect(r.err).toEqual([expected]);
  };

  it.each([
    [{ repository: "a/b" }, "repository"],
    [{ merge: { automatic: { allow: ["src/**"] } } }, "merge.automatic.allow"],
    [
      { merge: { automatic: { commands: ["npm test"] } } },
      "merge.automatic.commands",
    ],
  ])("refuses a preset that sets %o", async (settings, key) => {
    await refused(settings, `${ACME}: ${key}: a preset can't set this`);
  });

  it("refuses a preset that names another preset", async () => {
    await refused(
      { presets: [NODE] },
      `${ACME}: presets: a preset can't name another preset`,
    );
  });

  it("refuses a preset that leaves a plugin out", async () => {
    await refused(
      { plugins: { build: { reviewers: [{ agent: "x", off: true }] } } },
      `${ACME}: plugins.build.reviewers[0]: off: only .lunamill/config.yaml can leave a plugin out`,
    );
  });

  it("refuses a key Lunamill doesn't know in a plugin the repository's own file replaces", async () => {
    root = repo(
      own(
        [ACME],
        [
          "plugins:",
          "  build:",
          "    reviewers:",
          "      - agent: x",
          "        files: [src/**]",
        ],
      ),
    );
    lockPin(root, {
      name: ACME,
      commit: "1".repeat(40),
      poller: false,
      settings: {
        plugins: {
          build: { reviewers: [{ agent: "x", files: ["a"], nope: 1 }] },
        },
      },
      files: {},
    });
    const r = deps(root, { exists: () => true });
    expect(await config(["check"], r.d)).toBe(1);
    expect(r.err).toEqual([
      `${ACME}: plugins.build.reviewers[0].nope: unknown key`,
    ]);
  });

  it("refuses a preset with a key Lunamill doesn't know, as config check words it", async () => {
    await refused(
      { rules: { "small-change-lnes": 3 } },
      `${ACME}: rules.small-change-lnes: unknown key`,
    );
  });

  it.each([
    ".github/workflows/own.yml",
    ".claude/settings.json",
    ".claude/skills/../../.github/workflows/own.yml",
    ".claude/agents/nested/x.md",
  ])(
    "refuses a lock that has it ship %s, which is no agent's or skill's path",
    async (path) => {
      await refused(
        {},
        `.lunamill/config.lock: ${ACME}: ${path} is not an agent's, a skill's, or an approval policy's path`,
        { [path]: "sha256:0" },
      );
    },
  );

  it("takes a preset that names a ticket field for a heading of the repository's own", async () => {
    root = repo(own([ACME]));
    install(root, ACME, {
      "": {
        settings:
          "version: 1\ntickets:\n  fields:\n    proposed-docs: Docs draft\n",
      },
    });
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(0);
    expect(r.err).toEqual([]);
  });

  it("refuses a preset listed twice", async () => {
    root = repo(own([ACME, ACME]));
    install(root, ACME, { "": { settings: "version: 1\n" } });
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(1);
    expect(r.err).toEqual([`presets: ${ACME} is listed twice`]);
  });

  it("refuses off on a plugin no preset names", async () => {
    acme(
      [ACME],
      [
        "plugins:",
        "  build:",
        "    reviewers:",
        "      - agent: nobodys-reviewer",
        "        off: true",
      ],
    );
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(1);
    expect(r.err).toEqual([
      "plugins.build.reviewers: nobodys-reviewer: off, but no preset names it",
    ]);
  });
});

describe("a pinned preset's values", () => {
  /** What config check says with these settings pinned, as no command
   * pins them, and `body` in the repository's own file. */
  const checked = async (
    settings: Record<string, unknown>,
    body: string[] = [],
  ) => {
    root = repo(own([ACME], body));
    lockPin(root, {
      name: ACME,
      commit: "1".repeat(40),
      poller: false,
      settings,
      files: {},
    });
    const r = deps(root, { exists: () => true });
    return { code: await config(["check"], r.d), err: r.err };
  };
  const reviewer = { agent: "x", files: "src" };

  it.each<[string, Record<string, unknown>, string[]]>([
    [
      "pr-review.rounds: must be a whole number above zero",
      { "pr-review": { rounds: "zero" } },
      [],
    ],
    [
      "cloud.allowed-hosts can't name GitHub: a session in the cloud has no GitHub access",
      { cloud: { "allowed-hosts": ["github.com"] } },
      ["cloud:", "  allowed-hosts: [example.com]"],
    ],
    [
      'tickets.type "linear" is not supported. "github" is the only ticket system built.',
      { tickets: { type: "linear" } },
      [],
    ],
    [
      "builds.poll-minutes needs builds.trigger: github-action",
      { builds: { trigger: "manual", "poll-minutes": 10 } },
      [],
    ],
    [
      "plugins.build.reviewers[0].files: must be a list",
      { plugins: { build: { reviewers: [reviewer] } } },
      [],
    ],
  ])(
    "are named by the preset when in effect: %s",
    async (said, settings, body) => {
      const r = await checked(settings, body);
      expect(r.err).toEqual([`${ACME}: ${said}`]);
      expect(r.code).toBe(1);
    },
  );

  it("stop nothing when the repository's own file replaces them", async () => {
    const r = await checked({ "pr-review": { rounds: "zero" } }, [
      "pr-review:",
      "  rounds: 3",
    ]);
    expect(r.err).toEqual([]);
    expect(r.code).toBe(0);
  });

  it("stop nothing when a later preset replaces them", async () => {
    root = repo(own([ACME, NODE]));
    const at = { commit: "1".repeat(40), poller: false, files: {} };
    lockPin(root, {
      ...at,
      name: ACME,
      settings: { "pr-review": { rounds: "zero" } },
    });
    lockPin(root, {
      ...at,
      name: NODE,
      settings: { "pr-review": { rounds: 3 } },
    });
    const r = deps(root);
    expect(await config(["check"], r.d)).toBe(0);
    expect(r.err).toEqual([]);
  });

  it("are the repository's to complete when a setting they need is missing", async () => {
    const r = await checked({
      plugins: {
        build: {
          reviewers: [{ agent: "lunamill-ui-reviewer", files: ["src/**"] }],
        },
      },
    });
    expect(r.err).toEqual([
      ".lunamill/config.yaml: site: is required to list lunamill-ui-reviewer",
    ]);
    expect(r.code).toBe(1);
  });

  it("are not blamed for a fault that is another's, though one that is replaced is not valid", async () => {
    const r = await checked(
      {
        "pr-review": { rounds: "zero" },
        plugins: {
          build: {
            reviewers: [{ agent: "lunamill-ui-reviewer", files: ["src/**"] }],
          },
        },
      },
      ["pr-review:", "  rounds: 3"],
    );
    expect(r.err).toEqual([
      ".lunamill/config.yaml: site: is required to list lunamill-ui-reviewer",
    ]);
  });

  it("are not blamed for the repository's own value that is not valid", async () => {
    const r = await checked({ "pr-review": { rounds: "zero" } }, [
      "pr-review:",
      "  rounds: none",
    ]);
    expect(r.err).toEqual([
      ".lunamill/config.yaml: pr-review.rounds: must be a whole number above zero",
    ]);
  });
});

describe("a spec tool a preset names", () => {
  const installPreset = (specs: string) => {
    root = repo(
      [
        "version: 1",
        "repository: acme/billing",
        "presets:",
        `  - "${ACME}"`,
        "",
      ].join("\n"),
    );
    installAcme(root, `version: 1\n${specs}`);
  };
  const text = `version: 1\nrepository: acme/billing\npresets:\n  - "${ACME}"\n`;

  it("is what init finds, none included, so it asks nothing", async () => {
    installPreset("specs: none\n");
    expect(await presetSpecsAt(root)(text)).toBe("none");
  });

  it("is the tool a preset names", async () => {
    installPreset("specs: openspec\n");
    expect(await presetSpecsAt(root)(text)).toBe("openspec");
  });

  it("is null when the presets listed name no spec tool", async () => {
    installPreset("commands:\n  gate: [npm test]\n");
    expect(await presetSpecsAt(root)(text)).toBeNull();
  });
});

describe("a branch name a preset supplies", () => {
  const preset = [
    "version: 1",
    "code-host:",
    "  type: github",
    '  branch-name: "feature/{user}/{ticket}"',
    "",
  ].join("\n");
  const withoutOwn = () => {
    root = repo(
      [
        "version: 1",
        "repository: acme/billing",
        "presets:",
        `  - "${ACME}"`,
        "",
      ].join("\n"),
    );
    installAcme(root, preset);
  };

  it("is the pattern of a repository whose own file has none", async () => {
    withoutOwn();
    const { settings } = await resolveAt(root);
    expect(settings.codeHost.branchName).toBe("feature/{user}/{ticket}");
  });

  it("is what init finds, so it asks nothing", async () => {
    withoutOwn();
    const text =
      "version: 1\nrepository: acme/billing\npresets:\n" + `  - "${ACME}"\n`;
    expect(await presetBranchNameAt(root)(text)).toBe(
      "feature/{user}/{ticket}",
    );
  });

  it("is none to init when the presets listed set none", async () => {
    acme([ACME]);
    const text = `version: 1\nrepository: acme/billing\npresets:\n  - "${ACME}"\n`;
    expect(await presetBranchNameAt(root)(text)).toBeNull();
  });

  it("is none to init when a preset listed can't be read", async () => {
    withoutOwn();
    expect(
      await presetBranchNameAt(root)(
        "version: 1\nrepository: acme/billing\npresets:\n  - acme/missing\n",
      ),
    ).toBeNull();
  });

  it("is printed by config explain, marked with the preset's name", async () => {
    withoutOwn();
    const { out } = await explain();
    expect(lineOf(out, "branch-name:")).toMatch(
      /^branch-name: "feature\/\{user\}\/\{ticket\}" +# acme\/lunamill-config$/,
    );
  });
});

describe("lunamill config explain with presets", () => {
  it("marks a value from a preset with its name, and a disagreement with whether it is chosen", async () => {
    acme();
    let { out } = await explain();
    expect(lineOf(out, "rounds:")).toMatch(
      /^rounds: 3 +# acme\/lunamill-config\/\/node, not chosen yet$/,
    );
    put(
      root,
      ".lunamill/choices.yaml",
      `rules.small-change-lines: "${NODE}"\n`,
    );
    ({ out } = await explain());
    expect(lineOf(out, "small-change-lines:")).toMatch(
      /^small-change-lines: 30 +# acme\/lunamill-config\/\/node, chosen over acme\/lunamill-config$/,
    );
    expect(lineOf(out, "relock:")).toMatch(/^relock: npm install +# default$/);
  });

  it("marks a value of .lunamill/config.yaml that replaces a preset's, and leaves its own unmarked", async () => {
    acme([ACME, NODE], ["rules:", "  small-change-lines: 50"]);
    const { out } = await explain();
    expect(lineOf(out, "small-change-lines:")).toMatch(
      /^small-change-lines: 50 +# over acme\/lunamill-config and acme\/lunamill-config\/\/node$/,
    );
    expect(lineOf(out, "repository:")).toBe("repository: acme/billing");
  });

  it.each([
    [[], /^ {2}enabled: false +# acme\/lunamill-config$/],
    [["telemetry: true"], /^ {2}enabled: true +# over acme\/lunamill-config$/],
  ])(
    "marks telemetry.enabled under a preset's false and the repository's %j",
    async (body, enabled) => {
      root = repo(own([ACME, NODE], body));
      installAcme(root, `${ACME_SETTINGS}telemetry: false\n`);
      const { out } = await explain();
      const at = out.indexOf("telemetry:");
      expect(out.slice(at + 1, at + 4)).toEqual([
        expect.stringMatching(enabled),
        expect.stringMatching(/^ {2}detail: skills +# default$/),
        "merge:",
      ]);
    },
  );

  it("marks each item of a list that adds up with the layer it came from", async () => {
    acme([ACME, NODE], ["merge:", "  automatic:", "    deny: [node]"]);
    const { out } = await explain();
    expect(lineOf(out, "- package-lock.json")).toMatch(
      /^- package-lock.json +# acme\/lunamill-config\/\/node$/,
    );
    expect(lineOf(out, "- node")).toBe("- node");
    expect(lineOf(out, "- agent: acme-security-reviewer")).toMatch(
      /# acme\/lunamill-config$/,
    );
  });

  it("marks each of cloud.allowed-hosts with the layer it came from, a wildcard in quotes", async () => {
    root = repo(own([ACME], ["cloud:", '  allowed-hosts: ["*.own.example"]']));
    installAcme(root, "version: 1\ncloud:\n  allowed-hosts: [acme.example]\n");
    const { out } = await explain();
    expect(lineOf(out, "- acme.example")).toMatch(
      /^- acme\.example +# acme\/lunamill-config$/,
    );
    expect(lineOf(out, '- "*.own')).toBe('- "*.own.example"');
  });
});

describe("reading the settings from the lock", () => {
  const settings = `version: 1\nrepository: o/r\n${CODE_HOST_YAML}\n`;
  const lock = (over: Record<string, string> = {}) =>
    [
      "version: 1.0.0",
      over.presets ?? "presets: []",
      `settings-hash: ${over.hash ?? settingsHash(settings, null)}`,
      over.settings ??
        'settings:\n  version: 1\n  repository: o/r\n  code-host:\n    type: github\n    branch-name: "{ticket}"\n  pr-review:\n    rounds: 7  # @x/y',
      "overridden: {}",
      "files: []",
      "",
    ].join("\n");
  const lockDeps = (text: string | null, over: Partial<Deps> = {}) => {
    root = repo(settings);
    return deps(root, {
      lock: { read: () => text, check: true },
      ...over,
    });
  };

  it("reads every setting from the lock's settings, not .lunamill/config.yaml", async () => {
    const { d } = lockDeps(lock());
    expect((await loadSettings(d)).prReview.rounds).toBe(7);
  });

  it("prints the lock's settings lines for config explain", async () => {
    const r = lockDeps(lock());
    expect(await config(["explain"], r.d)).toBe(0);
    expect(r.out).toEqual([
      '# The config in effect. "# default" marks lunamill\'s own value,',
      "# a preset's name marks that preset's, and an unmarked line is yours.",
      "version: 1",
      "repository: o/r",
      ...CODE_HOST_YAML.split("\n"),
      "pr-review:",
      "  rounds: 7  # @x/y",
    ]);
  });

  it("colors the lock's settings lines as it colors resolved ones", async () => {
    const r = lockDeps(lock());
    const looks: string[] = [];
    expect(await config(["explain"], { ...r.d, out: into([], looks) })).toBe(0);
    expect(looks.at(-1)).toBe("  rounds: 7  {skip:# @x/y}");
  });

  const stops = async (d: Deps, message: string) => {
    await expect(loadSettings(d)).rejects.toThrow(message);
    const err: string[] = [];
    expect(await config(["get", "repository"], { ...d, err: into(err) })).toBe(
      1,
    );
    expect(err).toEqual([message]);
  };

  it("stops, naming sync, when .lunamill/config.yaml changed since the last sync", async () => {
    const { d } = lockDeps(lock({ hash: settingsHash("old", null) }));
    await stops(
      d,
      ".lunamill/config.yaml changed since the last sync. Run: lunamill sync",
    );
  });

  it("names the choices file when it is the one that changed", async () => {
    const { d } = lockDeps(lock(), {
      readChoices: () => 'a: "b"\n',
      changed: () => [".lunamill/choices.yaml"],
    });
    await stops(
      d,
      ".lunamill/choices.yaml changed since the last sync. Run: lunamill sync",
    );
  });

  it("stops with one line naming sync when the lock can't be read", async () => {
    const { d } = lockDeps(
      "settings:\n<<<<<<< HEAD\n  a: 1\n=======\n  a: 2\n>>>>>>> b\n",
    );
    await stops(d, ".lunamill/config.lock can't be read. Run: lunamill sync");
  });

  it("stops on a lock from an earlier release, which has no settings", async () => {
    const { d } = lockDeps("# old\nversion: 0.4.0\nfiles:\n  - a\n");
    await stops(
      d,
      ".lunamill/config.lock is from an earlier version of Lunamill. Run: lunamill sync",
    );
  });

  it("stops on a lock whose settings have old names, as from an earlier release", async () => {
    const { d } = lockDeps(
      lock({
        settings:
          'settings:\n  version: 1\n  repository: o/r\n  code-host:\n    type: github\n    branch-name: "{ticket}"\n  auto-merge:\n    allow: []  # default',
      }),
    );
    await stops(
      d,
      ".lunamill/config.lock is from an earlier version of Lunamill. Run: lunamill sync",
    );
  });

  it("stops when there is no lock", async () => {
    const { d } = lockDeps(null);
    await stops(d, ".lunamill/config.lock is missing. Run: lunamill sync");
  });

  it("names the first reason in order: missing, earlier, changed", () => {
    const at = (over: Partial<StaleDeps>) =>
      staleReason({
        lock: lock(),
        own: settings,
        choices: null,
        changed: () => [],
        load: yaml,
        ...over,
      });
    const stale = settingsHash("old", null);
    expect(at({ lock: null })).toContain("is missing");
    expect(
      at({ lock: `version: 0.4.0\nsettings-hash: ${stale}\nfiles: []\n` }),
    ).toContain("earlier version");
    expect(at({ lock: lock({ hash: stale }) })).toContain(
      "changed since the last sync",
    );
    expect(at({})).toBeNull();
  });

  it("is current whatever commit a preset is pinned at, with nothing of it on this machine", () => {
    expect(
      staleReason({
        lock: lock({
          presets: `presets:\n  - name: ${ACME}\n    commit: ${"1".repeat(40)}\n    settings: {}\n    files: {}`,
        }),
        own: settings,
        choices: null,
        changed: () => [],
        load: yaml,
      }),
    ).toBeNull();
  });

  it("reads the lock LUNAMILL_LOCK names without checking it is current", async () => {
    root = repo(settings);
    put(root, "base.lock", lock({ hash: settingsHash("anything else", null) }));
    const d = defaultDeps(root, { LUNAMILL_LOCK: join(root, "base.lock") });
    expect((await loadSettings(d)).prReview.rounds).toBe(7);
  });

  it("reads the file LUNAMILL_CONFIG names, with no lock", async () => {
    root = repo(settings);
    put(root, "try.yaml", own([], ["pr-review:", "  rounds: 6"]));
    const d = defaultDeps(root, { LUNAMILL_CONFIG: join(root, "try.yaml") });
    expect((await loadSettings(d)).prReview.rounds).toBe(6);
  });

  it("stops on a file LUNAMILL_CONFIG names that lists presets, even ones the lock pins", async () => {
    root = repo(settings);
    installAcme(root);
    put(root, "try.yaml", own([NODE]));
    const d = defaultDeps(root, { LUNAMILL_CONFIG: join(root, "try.yaml") });
    await expect(loadSettings(d)).rejects.toThrow(
      "LUNAMILL_CONFIG: presets are read through the lock. Use LUNAMILL_LOCK",
    );
    const err: string[] = [];
    expect(await config(["get", "repository"], { ...d, err: into(err) })).toBe(
      1,
    );
    expect(err).toEqual([
      "LUNAMILL_CONFIG: presets are read through the lock. Use LUNAMILL_LOCK",
    ]);
  });
});

describe("the version of Lunamill a lock names", () => {
  it("is its version line, whatever follows it", () => {
    expect(lockedVersion("# a comment\nversion: 0.3.0\npresets: []\n")).toBe(
      "0.3.0",
    );
  });

  it("is none for a lock that is missing or names none", () => {
    expect(lockedVersion(null)).toBeNull();
    expect(lockedVersion("presets: []\n  version: 1\n")).toBeNull();
  });
});

describe("a preset for some folders", () => {
  const PY = "acme/python";
  const python = (settings: string) => {
    install(root, PY, { "": { settings: `version: 1\n${settings}` } });
  };
  const forServices = (body: string[] = [], also: string[] = []) => {
    root = repo(own([...also, `{name: ${PY}, in: services/*}`], body));
    installAcme(root);
  };

  it("adds its commands after yours, each in its folders, its paths read from each", async () => {
    forServices(["commands:", "  gate: [npm run lint]"]);
    python(
      "commands:\n  gate:\n    - pytest\n    - run: ruff check\n      files: [src/**]\n",
    );
    const { gate } = (await resolveAt(root)).settings.commands;
    expect(gate).toEqual([
      { run: "npm run lint", in: null, files: null, report: null },
      { run: "pytest", in: ["services/*"], files: null, report: null },
      {
        run: "ruff check",
        in: ["services/*"],
        files: ["./src/**"],
        report: null,
      },
    ]);
  });

  it("adds its relock to the default npm install", async () => {
    forServices();
    python("commands:\n  relock: poetry lock\n");
    expect(
      (await resolveAt(root)).settings.commands.relock.map((c) => c.run),
    ).toEqual(["npm install", "poetry lock"]);
  });

  it("puts your text test-one after its items", async () => {
    forServices(["commands:", "  test-one: make test"]);
    python("commands:\n  test-one: pytest $FILE\n");
    expect(
      (await resolveAt(root)).settings.commands.testOne.map((c) => [
        c.run,
        c.in,
      ]),
    ).toEqual([
      ["pytest $FILE", ["services/*"]],
      ["make test", null],
    ]);
  });

  it("gives its reviewer its folders, and one reviewer to two presets that give it", async () => {
    root = repo(
      own([`{name: ${PY}, in: services/*}`, `{name: ${PY}, in: workers/*}`]),
    );
    installAcme(root);
    put(root, ".claude/agents/py-reviewer.md", "---\nname: py-reviewer\n---\n");
    put(
      root,
      ".claude/agents/lunamill-test-reviewer.md",
      "---\nname: lunamill-test-reviewer\n---\n",
    );
    python("plugins:\n  test:\n    reviewers:\n      - agent: py-reviewer\n");
    const reviewers = (await resolveAt(root)).settings.plugins.filter(
      (p) => p.name === "py-reviewer",
    );
    expect(reviewers.map((p) => p.files)).toEqual([
      ["services/*/**", "workers/*/**"],
    ]);
  });

  it("adds its site for its folders beside yours", async () => {
    forServices([
      "site:",
      "  start: npm start",
      "  url: http://localhost:$PORT",
      "  in: web",
    ]);
    python(
      "site:\n  start: python -m http.server $PORT\n  url: http://localhost:$PORT\n",
    );
    put(root, "web/index.html", "");
    expect(
      (await resolveAt(root)).settings.sites.map((x) => [x.start, x.in]),
    ).toEqual([
      ["npm start", ["web"]],
      ["python -m http.server $PORT", ["services/*"]],
    ]);
  });

  it("keeps Lunamill's test reviewer for the rest of the repository when it adds one", async () => {
    forServices();
    put(root, ".claude/agents/py-reviewer.md", "---\nname: py-reviewer\n---\n");
    put(
      root,
      ".claude/agents/lunamill-test-reviewer.md",
      "---\nname: lunamill-test-reviewer\n---\n",
    );
    python("plugins:\n  test:\n    reviewers:\n      - agent: py-reviewer\n");
    const { settings } = await resolveAt(root);
    expect(
      pluginsOf(settings, () => true)
        .filter((p) => p.role === "test-reviewer")
        .map((p) => [p.name, p.files]),
    ).toEqual([
      ["lunamill-test-reviewer", []],
      ["py-reviewer", ["services/*/**"]],
    ]);
  });

  it("refuses a setting that is the repository's", async () => {
    forServices();
    python("pr-review:\n  rounds: 4\n");
    await expect(resolveAt(root)).rejects.toThrow(
      "presets[0]: acme/python sets pr-review, which a preset for some folders can't",
    );
  });

  it("refuses the same preset for the same folders twice", async () => {
    root = repo(
      own([`{name: ${PY}, in: services/*}`, `{name: ${PY}, in: services/*}`]),
    );
    installAcme(root);
    python("commands:\n  gate: [pytest]\n");
    await expect(resolveAt(root)).rejects.toThrow(
      "presets: acme/python --in services/* is listed twice",
    );
  });
});

describe("approval policies from presets", () => {
  const POLICY = [
    "merge:",
    "  approval-policies:",
    "    - name: licenses",
    "      run: node .lunamill/approval-policies/licenses/check.mjs",
    "      files: [package-lock.json]",
    "",
  ].join("\n");

  it("ships a policy's folder, written to .lunamill/approval-policies/", async () => {
    root = repo(own([ACME]));
    install(root, ACME, {
      "": {
        settings: `version: 1\n${POLICY}`,
        others: { "approval-policies/licenses/check.mjs": "check\n" },
      },
    });
    const { settings, resolution } = await resolveAt(root);
    expect(settings.merge.approvalPolicies.map((p) => p.name)).toEqual([
      "licenses",
      "credentials",
    ]);
    expect(
      resolution.files.get(".lunamill/approval-policies/licenses/check.mjs")
        ?.from,
    ).toBe(ACME);
  });

  it("replaces an earlier preset's policy with a later one of the same name", async () => {
    root = repo(own([ACME, "other/preset"]));
    install(root, ACME, { "": { settings: `version: 1\n${POLICY}` } });
    install(root, "other/preset", {
      "": {
        settings: [
          "version: 1",
          "merge:",
          "  approval-policies:",
          "    - name: licenses",
          "      run: node strict.mjs",
          "      files: [package-lock.json]",
          "",
        ].join("\n"),
      },
    });
    const { settings } = await resolveAt(root);
    expect(settings.merge.approvalPolicies.map((p) => p.run)).toEqual([
      "node strict.mjs",
      LUNAMILL_POLICY.run,
    ]);
    const { out } = await explain();
    expect(lineOf(out, "- name: licenses")).toMatch(
      /^- name: licenses +# other\/preset, not chosen yet$/,
    );
  });

  it("turns one of a preset's policies off with off: true in your own file, keeping the rest", async () => {
    root = repo(
      own(
        [ACME],
        [
          "merge:",
          "  approval-policies:",
          "    - name: licenses",
          "      off: true",
        ],
      ),
    );
    const both = `${POLICY}    - name: migrations\n      run: node m.mjs\n      files: [db/**]\n`;
    install(root, ACME, { "": { settings: `version: 1\n${both}` } });
    expect(
      (await resolveAt(root)).settings.merge.approvalPolicies.map(
        (p) => p.name,
      ),
    ).toEqual(["migrations", "credentials"]);
  });

  it("turns Lunamill's own credentials policy off with off: true in your own file, which no preset names", async () => {
    root = repo(
      own(
        [ACME],
        [
          "merge:",
          "  approval-policies:",
          "    - name: credentials",
          "      off: true",
        ],
      ),
    );
    install(root, ACME, { "": { settings: "version: 1\n" } });
    expect((await resolveAt(root)).settings.merge.approvalPolicies).toEqual([]);
  });

  it("runs a policy a preset names under .claude/, from .lunamill/", async () => {
    root = repo(own([ACME]));
    install(root, ACME, {
      "": {
        settings: `version: 1\n${POLICY.replace(".lunamill/", ".claude/")}`,
      },
    });
    const [policy] = (await resolveAt(root)).settings.merge.approvalPolicies;
    expect(policy?.run).toBe(
      "node .lunamill/approval-policies/licenses/check.mjs",
    );
  });

  it("gives a preset's policies only its folders when it is added with --in", async () => {
    root = repo(own([`{name: ${ACME}, in: services/*}`]));
    install(root, ACME, { "": { settings: `version: 1\n${POLICY}` } });
    expect((await resolveAt(root)).settings.merge.approvalPolicies).toEqual([
      {
        name: "licenses",
        run: "node .lunamill/approval-policies/licenses/check.mjs",
        agent: null,
        in: ["services/*"],
        files: ["./package-lock.json"],
      },
      LUNAMILL_POLICY,
    ]);
  });
});

describe("where a shipped file is in its preset's folder", () => {
  it.each([
    [".claude/agents/rev.md", "agents/rev.md"],
    [".claude/skills/s/SKILL.md", "skills/s/SKILL.md"],
    [".lunamill/approval-policies/p/run.mts", "approval-policies/p/run.mts"],
  ])("finds %s at %s", (to, from) => {
    expect(shippedFrom(to)).toBe(from);
  });
});

/** The settings of the ticket's example: a preset with a board, its
 * columns and fields, and builds a schedule starts. */
const COLUMNS = [
  "    backlog: Backlog",
  "    refining: none",
  "    ready: Go",
  "    building: Building",
  "    review: Review",
  "    done: Done",
];
const BOARD_SETTINGS = [
  "version: 1",
  "tickets:",
  "  board: 7",
  "  columns:",
  ...COLUMNS,
  "  fields:",
  "    session: Agent",
  "    decisions: Choices",
  "builds:",
  "  trigger: github-action",
  "  poll-minutes: 10",
  "",
].join("\n");

const LATER = "acme/later";

/** A repository whose file has `body`, following ACME's preset and, where
 * they are given, `later` after it and `choices` between them. */
const following = (
  acme: string,
  body: string[] = [],
  { later, choices }: { later?: string; choices?: string } = {},
) => {
  root = repo(own(later === undefined ? [ACME] : [ACME, LATER], body));
  install(root, ACME, { "": { settings: acme } });
  if (later !== undefined) install(root, LATER, { "": { settings: later } });
  if (choices) put(root, ".lunamill/choices.yaml", choices);
};

const check = async () => {
  const r = deps(root);
  const code = await config(["check"], r.d);
  return { code, err: r.err };
};

describe("a preset's value that only made sense beside the one replaced", () => {
  it.each(["own-server", "manual"])(
    "drops the preset's poll-minutes with builds.trigger: %s",
    async (trigger) => {
      following(BOARD_SETTINGS, ["builds:", `  trigger: ${trigger}`]);
      const { settings, resolution } = await resolveAt(root);
      expect(settings.builds).toEqual({
        trigger,
        pollMinutes: 5,
        maxPerHour: 20,
      });
      expect(settings.tickets.board).toBe(7);
      expect(resolution.overridden.get("builds.poll-minutes")).toEqual([
        { from: ACME, value: 10 },
      ]);
    },
  );

  it("drops the preset's columns, board fields, trigger, and interval with tickets.board: none", async () => {
    following(BOARD_SETTINGS, ["tickets:", "  board: none"]);
    const { settings, resolution } = await resolveAt(root);
    expect(settings.tickets.board).toBeNull();
    expect(settings.tickets.columns.ready).toEqual(["Ready"]);
    expect(settings.tickets.fields.session).toBe("Session");
    expect(settings.tickets.ticketFields.decisions).toBe("Choices");
    expect(settings.builds.trigger).toBe("manual");
    expect(resolution.sources.has("tickets.columns.ready")).toBe(false);
  });

  it("keeps the trigger .lunamill/config.yaml sets beside tickets.board: none", async () => {
    following(BOARD_SETTINGS, [
      "tickets:",
      "  board: none",
      "builds:",
      "  trigger: github-action",
    ]);
    const { builds } = (await resolveAt(root)).settings;
    expect([builds.trigger, builds.pollMinutes]).toEqual(["github-action", 5]);
  });

  it("keeps the preset's columns with tickets.board: none where the ticket system has statuses of its own", () => {
    const { raw } = combine({
      layers: [
        { name: ACME, raw: yaml(BOARD_SETTINGS) as Record<string, unknown> },
        { name: OWN, raw: { tickets: { board: "none" } } },
      ],
      choices: {},
      statuses: ["github"],
    });
    expect(raw.tickets).toMatchObject({
      board: "none",
      columns: { ready: "Go" },
    });
    expect(raw.builds).toEqual({});
  });

  it("drops the preset's trigger and interval with tickets.columns.ready: none, keeping its other columns", async () => {
    following(BOARD_SETTINGS, ["tickets:", "  columns:", "    ready: none"]);
    const { settings } = await resolveAt(root);
    expect(settings.builds.trigger).toBe("manual");
    expect(settings.tickets.columns.ready).toBeNull();
    expect(settings.tickets.columns.building).toEqual(["Building"]);
  });

  it("accepts tickets.columns.ready: none with builds.trigger: manual", async () => {
    following(BOARD_SETTINGS, [
      "tickets:",
      "  columns:",
      "    ready: none",
      "builds:",
      "  trigger: manual",
    ]);
    expect(await check()).toEqual({ code: 0, err: [] });
  });

  it("refuses a repository that writes both halves itself", async () => {
    following(BOARD_SETTINGS, [
      "builds:",
      "  trigger: manual",
      "  poll-minutes: 15",
    ]);
    expect(await check()).toEqual({
      code: 1,
      err: [
        ".lunamill/config.yaml: builds.poll-minutes needs builds.trigger: github-action",
      ],
    });
  });

  const MANUAL = "version: 1\nbuilds:\n  trigger: manual\n";

  it("drops an earlier preset's value for a later preset's line", async () => {
    following(BOARD_SETTINGS, [], { later: MANUAL });
    expect((await resolveAt(root)).settings.builds.trigger).toBe("manual");
  });

  it("refuses a later preset's value beside an earlier preset's line", async () => {
    following(MANUAL, [], {
      later: "version: 1\nbuilds:\n  poll-minutes: 15\n",
    });
    expect(await check()).toEqual({
      code: 1,
      err: [
        `${LATER}: builds.poll-minutes needs builds.trigger: github-action`,
      ],
    });
  });

  it("drops the later preset's value where a choice names the earlier one's line", async () => {
    following(MANUAL, [], {
      later: BOARD_SETTINGS,
      choices: `builds.trigger: "${ACME}"\n`,
    });
    const { settings } = await resolveAt(root);
    expect(settings.builds.trigger).toBe("manual");
    expect(settings.tickets.board).toBe(7);
  });

  it.each<[string, string[], string | undefined]>([
    ["a choice", [], `builds.trigger: "${ACME}"\n`],
    ["your own line", ["builds:", "  trigger: github-action"], undefined],
  ])(
    "keeps an earlier preset's interval when %s sets aside the later one's trigger",
    async (_, body, choices) => {
      following(BOARD_SETTINGS, body, { later: MANUAL, choices });
      expect((await resolveAt(root)).settings.builds.pollMinutes).toBe(10);
    },
  );

  const SITE = "site:\n  start: npm start\n  url: http://localhost:$PORT\n";
  const REVIEWERS = (agent: string) =>
    `plugins:\n  build:\n    reviewers:\n      - agent: ${agent}\n        files: [web/**]\n      - agent: acme-reviewer\n        files: [src/**]\n`;

  it.each<[string, string[]]>([
    ["alone", []],
    [
      "beside off: true on the reviewer",
      [
        "plugins:",
        "  build:",
        "    reviewers:",
        "      - agent: lunamill-ui-reviewer",
        "        off: true",
      ],
    ],
  ])(
    "drops the preset's site and the plugins that need one with site: none %s",
    async (_, off) => {
      following(
        `version: 1\n${SITE}${REVIEWERS("lunamill-ui-reviewer")}  refine:\n    mockups:\n      skill: lunamill-design\n`,
        ["site: none", ...off],
      );
      const { settings, plugins } = await resolveAt(root, {
        exists: () => true,
      }).then((r) => ({
        settings: r.settings,
        plugins: pluginsOf(r.settings, r.exists).map((p) => p.name),
      }));
      expect(settings.sites).toEqual([]);
      expect(plugins).toContain("acme-reviewer");
      expect(plugins).not.toContain("lunamill-ui-reviewer");
      expect(plugins).not.toContain("lunamill-design");
    },
  );

  it("drops the site and lunamill-ui-reviewer of a preset for some folders with site: none", async () => {
    root = repo(own([`{name: ${ACME}, in: apps/web}`], ["site: none"]));
    install(root, ACME, {
      "": {
        settings: `version: 1\n${SITE}${REVIEWERS("lunamill-ui-reviewer")}`,
      },
    });
    const { settings } = await resolveAt(root, { exists: () => true });
    expect(settings.sites).toEqual([]);
    expect(settings.plugins.map((p) => p.name)).toEqual(["acme-reviewer"]);
  });

  it("still refuses a preset's lunamill-ui-reviewer in a repository with no site line", async () => {
    following(`version: 1\n${REVIEWERS("lunamill-ui-reviewer")}`);
    expect((await check()).err).toEqual([
      ".lunamill/config.yaml: site: is required to list lunamill-ui-reviewer",
    ]);
  });

  const NO_E2E = ["commands:", "  end-to-end: none"];
  it.each<[string, string[], string | undefined]>([
    ["your file", NO_E2E, undefined],
    ["a later preset", [], ["version: 1", ...NO_E2E, ""].join("\n")],
  ])(
    "drops the preset's lunamill-e2e-reviewer with commands.end-to-end: none in %s",
    async (_, body, later) => {
      following(
        `version: 1\ncommands:\n  end-to-end: npx playwright test $FILE\n${REVIEWERS("lunamill-e2e-reviewer")}`,
        body,
        { later },
      );
      const { settings } = await resolveAt(root, { exists: () => true });
      expect(settings.commands.endToEnd).toEqual([]);
      expect(settings.plugins.map((p) => p.name)).toEqual(["acme-reviewer"]);
    },
  );
});

/** The lines of config.yaml that give the key at `path` this value. */
const block = (path: string, value: string) =>
  path
    .split(".")
    .map(
      (k, i, all) =>
        `${"  ".repeat(i)}${k}:${i === all.length - 1 ? ` ${value}` : ""}`,
    );

describe("turning off what a preset sets", () => {
  const EVERYTHING = [
    "version: 1",
    "specs:",
    "  type: openspec",
    "  check: make specs",
    "commands:",
    "  before-cloud-session: [make tools]",
    "  before-commit: [make lint]",
    "  gate: [make check]",
    "  test-one: make test",
    "  end-to-end: make e2e",
    "  coverage:",
    "    run: make coverage",
    "    report: out/lcov.info",
    "  relock: make lock",
    "site:",
    "  start: npm start",
    "  url: http://localhost:$PORT",
    "  design-guide: DESIGN.md",
    "  pages: [/a]",
    "  widths: [500]",
    "  hide: [.ad]",
    "  checks: [contrast]",
    "cloud:",
    "  allowed-hosts: [acme.example]",
    "plugins:",
    "  refine:",
    "    refiner: { skill: acme-refine }",
    "    mockups: { skill: acme-mockups }",
    "  build:",
    "    builders: [{ skill: acme-build, labels: [x] }]",
    "    reviewers: [{ agent: acme-reviewer, files: [src/**] }]",
    "  test:",
    "    prover: { skill: acme-prove }",
    "    reviewers: [{ agent: acme-tester }]",
    "  conflicts:",
    "    resolvers: [{ skill: acme-resolve, files: [gen/**] }]",
    "",
  ].join("\n");
  const all = { exists: () => true };

  it.each<[string, string, (s: Settings) => unknown, unknown]>([
    ...["none", "[]"].flatMap(
      (v): [string, string, (s: Settings) => unknown, unknown][] => [
        [
          "commands.before-cloud-session",
          v,
          (s) => s.commands.beforeCloudSession,
          [],
        ],
        ["commands.before-commit", v, (s) => s.commands.beforeCommit, []],
        ["commands.gate", v, (s) => s.commands.gate, []],
        ["commands.test-one", v, (s) => s.commands.testOne, []],
        ["commands.end-to-end", v, (s) => s.commands.endToEnd, []],
        ["commands.coverage", v, (s) => s.commands.coverage, []],
        ["commands.relock", v, (s) => s.commands.relock, []],
        ["site", v, (s) => s.sites, []],
        ["site.pages", v, (s) => s.sites[0]!.pages, null],
        ["site.widths", v, (s) => s.sites[0]!.widths, [390, 1280]],
        ["site.hide", v, (s) => s.sites[0]!.hide, []],
        ["site.checks", v, (s) => s.sites[0]!.checks, []],
        ["cloud.allowed-hosts", v, (s) => s.cloud.allowedHosts, []],
      ],
    ),
    ["site.design-guide", "none", (s) => s.sites[0]!.designGuide, null],
    [
      "specs.check",
      "none",
      (s) => s.specCheck,
      "npx --no-install openspec validate --all --strict --no-interactive",
    ],
  ])("%s: %s leaves none of the preset's", async (path, value, of, off) => {
    following(EVERYTHING);
    expect(of((await resolveAt(root, all)).settings)).not.toEqual(off);
    following(EVERYTHING, block(path, value));
    expect(of((await resolveAt(root, all)).settings)).toEqual(off);
  });

  it.each<[string, string, string, string[]]>([
    ...["none", "[]"].flatMap((v): [string, string, string, string[]][] => [
      ["plugins.build.builders", v, "builder", []],
      ["plugins.build.reviewers", v, "reviewer", []],
      ["plugins.test.reviewers", v, "test-reviewer", []],
      ["plugins.conflicts.resolvers", v, "resolver", []],
    ]),
    ["plugins.refine.mockups", "none", "mockups", []],
    ["plugins.refine.refiner", "none", "refiner", ["lunamill-refine"]],
    ["plugins.test.prover", "none", "prover", ["lunamill-mutate"]],
  ])("%s: %s leaves the role %s with %j", async (path, value, role, names) => {
    following(EVERYTHING, block(path, value));
    const r = await resolveAt(root, all);
    expect(
      pluginsOf(r.settings, r.exists)
        .filter((p) => p.role === role)
        .map((p) => p.name),
    ).toEqual(names);
  });

  const PY = `{name: ${LATER}, in: services/*}`;
  const PYTHON =
    "version: 1\ncommands:\n  gate: [pytest]\n  relock: poetry lock\nplugins:\n  build:\n    reviewers: [{ agent: py-reviewer, files: [src/**] }]\n";

  it("leaves out what a preset for some folders adds to a setting that is none", async () => {
    root = repo(
      own(
        [PY],
        [
          "commands:",
          "  gate: none",
          "  relock: none",
          "plugins:",
          "  build:",
          "    reviewers: none",
        ],
      ),
    );
    install(root, LATER, { "": { settings: PYTHON } });
    const { settings } = await resolveAt(root, all);
    expect(settings.commands.gate).toEqual([]);
    expect(settings.commands.relock).toEqual([]);
    expect(settings.plugins).toEqual([]);
  });

  it("adds the commands of a preset for some folders over another preset's none", async () => {
    root = repo(own([ACME, PY]));
    install(root, ACME, {
      "": { settings: "version: 1\ncommands:\n  relock: none\n" },
    });
    install(root, LATER, { "": { settings: PYTHON } });
    expect(
      (await resolveAt(root, all)).settings.commands.relock.map((c) => c.run),
    ).toEqual(["poetry lock"]);
  });

  const WAITS =
    "version: 1\nmerge:\n  automatic:\n    deny: [infra/**]\n  approval-policies: [{ name: licenses, run: make licenses, files: [a] }]\n";
  it.each(["none", "[]"])(
    "refuses merge.automatic.deny as %s over a preset's",
    async (value) => {
      following(WAITS, block("merge.automatic.deny", value));
      expect((await check()).err).toEqual([
        `.lunamill/config.yaml: merge.automatic.deny: can't be none: ${ACME}'s list always applies`,
      ]);
    },
  );

  it.each(["none", "[]"])(
    "refuses merge.approval-policies as %s, naming each preset that sets it",
    async (value) => {
      following(WAITS, block("merge.approval-policies", value), {
        later: WAITS,
      });
      expect((await check()).err).toEqual([
        `.lunamill/config.yaml: merge.approval-policies: can't be none: ${ACME}'s and ${LATER}'s lists always apply; turn one off by name, with off: true`,
      ]);
    },
  );

  it.each([
    ["site", "Write none to turn it off, or take the line out"],
    ["commands.test-one", "Write none to turn it off, or take the line out"],
    ["cloud.allowed-hosts", "Write none to turn it off, or take the line out"],
    [
      "plugins.refine.mockups",
      "Write none to turn it off, or take the line out",
    ],
    ["specs", "Write none to turn it off, or take the line out"],
    ["commands", "Take the line out"],
    ["commands.coverage.run", "Take the line out"],
  ])("refuses %s left blank over a preset's", async (path, ends) => {
    following(EVERYTHING, block(path, ""));
    expect((await check()).err).toEqual([
      `.lunamill/config.yaml: ${path}: is blank, so ${ACME}'s still applies. ${ends}`,
    ]);
  });

  it("names every preset that sets a key left blank", async () => {
    following(EVERYTHING, block("specs.check", ""), {
      later: "version: 1\nspecs:\n  check: make other\n",
    });
    expect((await check()).err).toEqual([
      `.lunamill/config.yaml: specs.check: is blank, so ${ACME}'s and ${LATER}'s still apply. Write none to turn it off, or take the line out`,
    ]);
  });

  it("accepts an empty block no preset sets anything in", async () => {
    following("version: 1\npr-review: true\n", ["commands:"]);
    expect((await check()).code).toBe(0);
  });

  it.each([
    "site",
    "site.pages",
    "site.design-guide",
    "cloud.allowed-hosts",
    "plugins.refine.mockups",
    "plugins.build.reviewers",
  ])("refuses %s: none in a preset", async (path) => {
    root = repo(own([ACME]));
    lockPin(root, {
      name: ACME,
      commit: "1".repeat(40),
      poller: false,
      settings: yaml(block(path, "none").join("\n")) as Record<string, unknown>,
      files: {},
    });
    expect((await check()).err).toEqual([
      `${ACME}: ${path}: none: only .lunamill/config.yaml can turn this off`,
    ]);
  });

  it.each<[string, (s: Settings) => unknown, unknown]>([
    ["commands.test-one", (s) => s.commands.testOne, []],
    [
      "specs.check",
      (s) => s.specCheck,
      "npx --no-install openspec validate --all --strict --no-interactive",
    ],
    ["tickets.board", (s) => s.tickets.board, null],
  ])("takes a later preset's none for %s", async (path, of, expected) => {
    following(EVERYTHING + BOARD_SETTINGS.replace("version: 1\n", ""), [], {
      later: ["version: 1", ...block(path, "none"), ""].join("\n"),
    });
    expect(of((await resolveAt(root, all)).settings)).toEqual(expected);
  });
});

describe("lunamill config explain over what a line of yours turned off", () => {
  const lines = async () => (await explain()).out;

  it("prints a setting turned off with none, marked with the preset it is over", async () => {
    following(
      `version: 1
commands:
  test-one: make test
  coverage: { run: make coverage, report: out/lcov.info }
site: { start: npm start, url: "http://localhost:$PORT" }
cloud:
  allowed-hosts: [acme.example]
plugins:
  refine:
    mockups: { skill: acme-mockups }
`,
      [
        "commands:",
        "  test-one: none",
        "  coverage: none",
        "  end-to-end: none",
        "site: none",
        "cloud:",
        "  allowed-hosts: none",
        "plugins:",
        "  refine:",
        "    mockups: none",
      ],
    );
    const out = await lines();
    const over = (key: string, value: string) =>
      expect(lineOf(out, `${key}:`)).toMatch(
        new RegExp(`^${key}: ${value} +# over acme/lunamill-config$`),
      );
    over("test-one", "none");
    over("coverage", "none");
    over("site", "none");
    over("mockups", "none");
    over("allowed-hosts", "\\[\\]");
    expect(lineOf(out, "end-to-end:")).toBe("end-to-end: none");
  });

  it.each([
    ["tickets.board", "tickets\\.board"],
    ["tickets.columns.ready", "tickets\\.columns\\.ready"],
  ])(
    "marks the trigger that %s: none took away as the default",
    async (path, key) => {
      following(BOARD_SETTINGS, block(path, "none"));
      expect(lineOf(await lines(), "trigger:")).toMatch(
        new RegExp(`^trigger: manual +# default, since ${key} is none$`),
      );
    },
  );

  it("prints none of the board's values the preset sets as in effect with tickets.board: none", async () => {
    following(BOARD_SETTINGS, ["tickets:", "  board: none"]);
    const out = await lines();
    expect(lineOf(out, "board:")).toMatch(
      /^board: none +# over acme\/lunamill-config$/,
    );
    expect(lineOf(out, "ready:")).toBeUndefined();
    expect(lineOf(out, "session:") ?? "").not.toContain("Agent");
    expect(lineOf(out, "poll-minutes:")).toBeUndefined();
  });
});
