import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { resolveCommand } from "../src/cli.mts";
import { COMMANDS } from "../src/commands-list.mts";
import { lunamill, started } from "./in-process.ts";
import { marked } from "./printed";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const LAUNCHER = join(PACKAGE, "bin/lunamill.js");
const NAME = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8"))
  .name as string;

const factory = (
  args: string[],
  options: { cwd?: string; input?: string } = {},
) => lunamill(args, options);

describe("the commands the router knows", () => {
  it("have every command a workflow's step runs", () => {
    type Workflow = { jobs: Record<string, { steps?: { run?: string }[] }> };
    const run = readdirSync(".github/workflows")
      .filter((file) => file.endsWith(".yml"))
      .flatMap((file) =>
        Object.values(
          (
            parse(
              readFileSync(join(".github/workflows", file), "utf8"),
            ) as Workflow
          ).jobs,
        )
          .flatMap((job) => job.steps ?? [])
          .flatMap((step) => (step.run ?? "").split("\n"))
          .flatMap(
            (line) =>
              /^\s*(?:\w+="?\$\(|[A-Z_]+="[^"]*" )?lunamill ([a-z][^|>&)]*)/.exec(
                line,
              )?.[1] ?? [],
          )
          .map((command) => ({ file, command: command.trim() })),
      );

    expect(run.map(({ command }) => command)).toContain('merge-policy "$PR"');
    expect(
      run
        .filter(({ command }) => !resolveCommand(command.split(/\s+/)))
        .map(({ file, command }) => `${file}: lunamill ${command}`),
    ).toEqual([]);
  });

  // A subcommand the router does not list never reaches its command: the
  // router prints the usage and exits 2.
  it.each([
    ["pr", "src/pr.mts"],
    ["ticket", "src/ticket.mts"],
  ])("lists every factory %s subcommand its command handles", (word, file) => {
    const handled = [
      ...readFileSync(file, "utf8").matchAll(/^\s+case "([a-z-]+)":/gm),
    ].map((m) => m[1]);
    const listed = COMMANDS.filter((c) => c.words[0] === word).map(
      (c) => c.words[1],
    );

    expect(handled.length).toBeGreaterThan(5);
    expect(handled.filter((sub) => !listed.includes(sub))).toEqual([]);
  });

  it("routes every command the commands pages do not mark Planned", () => {
    const built = ["docs/reference/cli.md", "docs/reference/cli-internal.md"]
      .map((page) => readFileSync(join(PACKAGE, page), "utf8"))
      .join("\n")
      .split("\n")
      .filter((line) => /^\| `(?:npx --no-install )?lunamill/.test(line))
      .filter((line) => !/\|\s*Planned\s*\|\s*$/.test(line))
      .map((line) => /`(?:npx --no-install )?lunamill ([^`]*)`/.exec(line)![1])
      .map((command) => {
        const words = command.split(" ");
        const args = words.findIndex((w) => !/^[a-z][a-z-]*$/.test(w));
        return args < 0 ? words : words.slice(0, args);
      });
    const unrouted = built.filter((words) => {
      const found = resolveCommand(words);
      return !found || found.rest.length > 0;
    });

    expect(built.length).toBeGreaterThan(20);
    expect(unrouted.map((words) => words.join(" "))).toEqual([]);
  });
});

describe("Lunamill's usage", () => {
  /** The commands docs/reference/cli.md lists under a heading, by their
   * words. */
  const documented = (heading: string) => {
    const lines = readFileSync(
      join(PACKAGE, "docs/reference/cli.md"),
      "utf8",
    ).split("\n");
    const start = lines.findIndex((l) => l === heading);
    const end = lines.findIndex((l, i) => i > start && /^#{2,3} /.test(l));
    return lines
      .slice(start, end)
      .filter((l) => /^\| `lunamill /.test(l))
      .map((l) => /`lunamill ([^`]*)`/.exec(l)![1])
      .map((c) =>
        c
          .split(" ")
          .filter((w) => /^[a-z][a-z-]*$/.test(w))
          .join(" "),
      );
  };

  it("lists a person's commands in the docs' groups, each with what it does", async () => {
    const r = await factory([]);

    expect(r.status).toBe(2);
    expect(r.stderr.split("\n").slice(0, 4)).toEqual([
      "Usage: lunamill COMMAND",
      "",
      "Setting up",
      "  init                 Set a repository up, or turn a part on or off",
    ]);
    expect(r.stderr).toContain(
      "  preset choose KEY PRESET\n                       Record one of those choices without questions",
    );
    expect(r.stderr.trimEnd().split("\n").slice(-2)).toEqual([
      "The commands skills, hooks, and workflows run:",
      "     https://github.com/lunamill-ai/lunamill/blob/main/docs/reference/cli-internal.md",
    ]);
  });

  it("is in color where it goes to a terminal that takes it", async () => {
    const r = await lunamill([], {
      env: { ...process.env, FORCE_COLOR: "1" },
    });
    const [usage, , group, first] = r.stderr.split("\n").map(marked);
    expect(usage).toBe("Usage: {copy:lunamill COMMAND}");
    expect(group).toBe("{heading:Setting up}");
    expect(first).toBe(
      "  {copy:init}                 Set a repository up, or turn a part on or off",
    );
    expect(r.stderr).toContain("\u001b[36mpreset choose KEY PRESET\u001b[39m");
  });

  it("lists a person's commands, but for the six whose output is taken as it is", async () => {
    const words = (await factory([])).stderr
      .split("\n")
      .filter((l) => /^ {2}[a-z]/.test(l))
      .map((l) => resolveCommand(l.trim().split(/\s+/))!.command);
    expect(
      words.filter((c) => c.reads === "machine").map((c) => c.words.join(" ")),
    ).toEqual([
      "config get",
      "plugins",
      "preset changes",
      "specs list",
      "specs new",
      "default-branch",
    ]);
    const listed = new Set(words);
    expect(
      COMMANDS.filter(
        (c) => c.reads === "person" && !c.hidden && !listed.has(c),
      ),
    ).toEqual([]);
  });

  it.each([
    ["config", "get", "repository"],
    ["plugins"],
    ["specs", "list"],
    ["default-branch", "extra"],
    ["preset", "changes"],
    ["ticket", "view"],
    ["pr", "view"],
  ])(
    "factory %s %s prints no code whatever FORCE_COLOR is",
    async (...args) => {
      const r = await lunamill(args, {
        env: { ...process.env, FORCE_COLOR: "1" },
      });
      expect(r.stdout + r.stderr).not.toBe("");
      expect(r.stdout + r.stderr).not.toContain("\u001b");
    },
  );

  it("lists exactly the commands the docs list under a person's headings", async () => {
    const usage = (await factory([])).stderr.split("\n");
    const listed = usage
      .filter((l) => /^ {2}[a-z]/.test(l))
      // A name longer than the column is on a line of its own.
      .map((l) => (l[22] === " " ? l.slice(2, 23) : l.slice(2)).trim())
      .map((c) =>
        c
          .split(" ")
          .filter((w) => /^[a-z][a-z-]*$/.test(w))
          .join(" "),
      );
    const docs = [
      "## Setting up",
      "## Every day",
      "## Now and then",
      "## Presets",
      "## Your repository's commands",
    ].flatMap(documented);

    expect(new Set(listed)).toEqual(new Set(docs));
  });

  it("lists corrections list N under Every day", async () => {
    const usage = (await factory([])).stderr.split("\n");
    const at = usage.indexOf("Every day");
    const row = usage.findIndex((l) => l.includes("corrections list N"));
    expect(row).toBeGreaterThan(at);
    expect(usage.slice(at, row).includes("")).toBe(false);
    expect(usage[row]).toContain("Print what was corrected on ticket N");
  });

  it("says a command it does not have is not there, before the usage", async () => {
    const r = await factory(["ticket", "nonesuch"]);

    expect(r.status).toBe(2);
    expect(r.stderr.split("\n").slice(0, 3)).toEqual([
      'Lunamill has no command "ticket nonesuch".',
      "",
      "Usage: lunamill COMMAND",
    ]);
  });

  it("has no build-setup, which is before-cloud-session now", async () => {
    const r = await factory(["build-setup"]);

    expect(r.status).toBe(2);
    expect(r.stderr.split("\n")[0]).toBe(
      'Lunamill has no command "build-setup".',
    );
  });

  it("lists before-cloud-session where build-setup was, after relock", async () => {
    const lines = (await factory(["build-setup"])).stderr.split("\n");

    expect(
      lines.indexOf(
        "  before-cloud-session Run the commands under commands.before-cloud-session",
      ),
    ).toBe(lines.findIndex((l) => l.startsWith("  relock ")) + 1);
  });

  it.each([["--help"], ["-h"]])(
    "prints the usage alone for %s",
    async (flag) => {
      const r = await factory([flag]);

      expect(r.status).toBe(2);
      expect(r.stderr.split("\n")[0]).toBe("Usage: lunamill COMMAND");
    },
  );

  it("knows lunamill telemetry report and leaves it out of --help, as the rest of lunamill telemetry", async () => {
    const telemetry = resolveCommand(["telemetry", "report"])!.command;
    expect(telemetry.args).toBe("status|show|flush|report");
    expect((await factory(["--help"])).stderr).not.toMatch(/telemetry/);
  });

  it("knows lunamill session-end and leaves it out of --help", async () => {
    expect(resolveCommand(["session-end"])!.command.reads).toBe("machine");
    expect((await factory(["--help"])).stderr).not.toMatch(/session-end/);
  });
});

// Folders that each hold a checkout of lunamill's name whose cli prints
// which copy ran, and versions' single files that do the same.
describe("the launcher", () => {
  let dir: string;

  /** A checkout at `at` whose `src/cli.mts` prints `says`. */
  function fakeCheckout(at: string, says: string | null) {
    mkdirSync(join(at, "bin"), { recursive: true });
    for (const file of ["lunamill.js", "launch.js", "carry.js"])
      copyFileSync(join(PACKAGE, "bin", file), join(at, "bin", file));
    writeFileSync(
      join(at, "package.json"),
      JSON.stringify({ name: NAME, version: "0.3.0", type: "module" }),
    );
    if (says !== null) {
      mkdirSync(join(at, "src"), { recursive: true });
      writeFileSync(
        join(at, "src/cli.mts"),
        `console.log(${JSON.stringify(says)});\n`,
      );
    }
  }

  /** A version's single file, which prints `says`, its arguments, and the
   * version of the machine's copy it was told. */
  const singleFile = (says: string) =>
    `#!/bin/sh\necho "${says}: $* (machine $LUNAMILL_INSTALLED_VERSION)"\n`;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "factory-launcher-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("runs the source of the repository it was run from, not the checkout whose node_modules it came from", () => {
    // The main checkout's package, which npx finds up the tree.
    const main = join(dir, "main");
    fakeCheckout(main, "main");
    mkdirSync(join(main, ".git"));
    // A worktree with its own source and no node_modules.
    const worktree = join(main, ".claude/worktrees/w");
    fakeCheckout(worktree, "worktree");
    writeFileSync(join(worktree, ".git"), "gitdir: elsewhere\n");

    const out = execFileSync("node", [join(main, "bin/lunamill.js")], {
      cwd: join(worktree, "src"),
      encoding: "utf8",
      env: { ...process.env, LUNAMILL_SOURCE: "" },
    });

    expect(out.trim()).toBe("worktree");
  });

  /** A repository whose lock names `version`. */
  function repository(version: string) {
    const repo = join(dir, "repo");
    mkdirSync(join(repo, ".git"), { recursive: true });
    mkdirSync(join(repo, ".lunamill"));
    writeFileSync(
      join(repo, ".lunamill/config.lock"),
      `version: ${version}\npresets: []\n`,
    );
    return repo;
  }

  /** The machine's own copy, and the environment to start it in. */
  function machine(extra: Record<string, string> = {}) {
    const global = join(dir, "global");
    fakeCheckout(global, "the machine's 0.3.0");
    return {
      launcher: join(global, "bin/lunamill.js"),
      env: {
        ...process.env,
        XDG_CACHE_HOME: join(dir, "cache"),
        LUNAMILL_VERSION: "",
        LUNAMILL_SOURCE: "",
        LUNAMILL_INSTALLED_VERSION: "",
        ...extra,
      },
    };
  }

  /** A release of `version` that answers the launcher's downloads. */
  function release(version: string, file: string | null) {
    const base = `https://github.com/lunamill-ai/lunamill/releases/download/v${version}`;
    const name = `lunamill-${process.platform}-${process.arch}`;
    const answers: Record<string, object> = {};
    if (file !== null) {
      writeFileSync(join(dir, name), file);
      answers[`${base}/${name}`] = { status: 200, file: join(dir, name) };
      answers[`${base}/SHA256SUMS`] = {
        status: 200,
        body: `${createHash("sha256").update(file).digest("hex")}  ${name}\n`,
      };
    }
    writeFileSync(join(dir, "release.json"), JSON.stringify(answers));
    return {
      FAKE_RELEASE: join(dir, "release.json"),
      NODE_OPTIONS: `--import=${join(PACKAGE, "tests/fake-release.mts")}`,
    };
  }

  it("runs the cached single file of the version the repository's lock names, with the arguments, and tells it the machine's version", () => {
    const { launcher, env } = machine();
    const cached = join(dir, "cache/lunamill/versions/0.2.0");
    mkdirSync(cached, { recursive: true });
    writeFileSync(join(cached, "lunamill"), singleFile("cached 0.2.0"), {
      mode: 0o755,
    });

    const out = execFileSync("node", [launcher, "status", "--watch"], {
      cwd: repository("0.2.0"),
      encoding: "utf8",
      env,
    });

    expect(out.trim()).toBe("cached 0.2.0: status --watch (machine 0.3.0)");
  });

  it("downloads the version the lock names from its release once, checks it, and runs it", () => {
    const { launcher, env } = machine(
      release("0.2.0", singleFile("downloaded 0.2.0")),
    );
    const at = repository("0.2.0");
    const run = () =>
      spawnSync("node", [launcher, "status"], {
        cwd: at,
        encoding: "utf8",
        env,
      });

    const first = run();
    expect(first.stdout.trim()).toBe(
      "downloaded 0.2.0: status (machine 0.3.0)",
    );
    expect(first.stderr.trim()).toBe(
      "Downloading Lunamill 0.2.0, which this repository names. This happens once.",
    );
    expect(first.status).toBe(0);
    expect(readdirSync(join(dir, "cache/lunamill/versions/0.2.0"))).toEqual([
      "lunamill",
    ]);

    const second = run();
    expect(second.stdout.trim()).toBe(
      "downloaded 0.2.0: status (machine 0.3.0)",
    );
    expect(second.stderr).toBe("");
  });

  it("runs nothing and keeps nothing when the download does not match its checksum", () => {
    const sums = release("0.2.0", singleFile("downloaded 0.2.0"));
    writeFileSync(
      join(dir, `lunamill-${process.platform}-${process.arch}`),
      singleFile("another file"),
    );
    const { launcher, env } = machine(sums);

    const r = spawnSync("node", [launcher, "status"], {
      cwd: repository("0.2.0"),
      encoding: "utf8",
      env,
    });

    expect(r.status).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr.trim().split("\n").at(-1)).toBe(
      "✗ Lunamill 0.2.0's download did not match its checksum, and was not run. Run the command again.",
    );
    expect(existsSync(join(dir, "cache/lunamill/versions/0.2.0"))).toBe(false);
  });

  it("exits as the version it ran did", () => {
    const { launcher, env } = machine();
    const cached = join(dir, "cache/lunamill/versions/0.2.0");
    mkdirSync(cached, { recursive: true });
    writeFileSync(join(cached, "lunamill"), "#!/bin/sh\nexit 7\n", {
      mode: 0o755,
    });

    const r = spawnSync("node", [launcher, "status"], {
      cwd: repository("0.2.0"),
      encoding: "utf8",
      env,
    });

    expect(r.status).toBe(7);
  });

  it("runs itself where the repository names the version installed", () => {
    const { launcher, env } = machine();

    const out = execFileSync("node", [launcher], {
      cwd: repository("0.3.0"),
      encoding: "utf8",
      env,
    });

    expect(out.trim()).toBe("the machine's 0.3.0");
  });

  it("prints its own version and nothing else for --version, whatever the lock and LUNAMILL_VERSION name", () => {
    const { launcher, env } = machine({ LUNAMILL_VERSION: "0.4.0" });

    const r = spawnSync("node", [launcher, "--version"], {
      cwd: repository("0.2.0"),
      encoding: "utf8",
      env,
    });

    expect(r.stdout).toBe("0.3.0\n");
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });

  it("runs the checkout LUNAMILL_SOURCE names in a repository whose lock names a version", () => {
    const source = join(dir, "code/lunamill");
    fakeCheckout(source, "the source in code/lunamill");
    const { launcher, env } = machine({ LUNAMILL_SOURCE: source });

    const out = execFileSync("node", [launcher, "doctor"], {
      cwd: repository("0.2.0"),
      encoding: "utf8",
      env,
    });

    expect(out.trim()).toBe("the source in code/lunamill");
  });

  it("stops on a LUNAMILL_SOURCE that is not a checkout of Lunamill, and exits 1", () => {
    const { launcher, env } = machine({ LUNAMILL_SOURCE: dir });

    const r = spawnSync("node", [launcher, "doctor"], {
      cwd: repository("0.3.0"),
      encoding: "utf8",
      env,
    });

    expect(r.status).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr.trim()).toBe(
      `✗ LUNAMILL_SOURCE is ${dir}, which is not a checkout of Lunamill. Point it at one, or unset it.`,
    );
  });

  it("stops on a lock that names no release, and exits 1", () => {
    const { launcher, env } = machine();

    const r = spawnSync("node", [launcher], {
      cwd: repository("banana"),
      encoding: "utf8",
      env,
    });

    expect(r.status).toBe(1);
    expect(r.stdout).toBe("");
    expect(r.stderr.trim()).toBe(
      "✗ .lunamill/config.lock names Lunamill banana, which is not a release. Run: lunamill update",
    );
  });

  it("marks what stops it in red, and dims that it downloads, in color", () => {
    // A release with no file, so nothing is downloaded.
    const { launcher, env } = machine({
      ...release("9.9.9", null),
      FORCE_COLOR: "1",
    });
    const at = repository("banana");
    const lines = (version: string) => {
      writeFileSync(
        join(at, ".lunamill/config.lock"),
        readFileSync(join(at, ".lunamill/config.lock"), "utf8").replace(
          /banana|9\.9\.9/,
          version,
        ),
      );
      return spawnSync("node", [launcher], { cwd: at, encoding: "utf8", env })
        .stderr.trim()
        .split("\n")
        .map(marked);
    };

    expect(lines("banana")).toEqual([
      "{bad:✗} .lunamill/config.lock names Lunamill banana, which is not a release. Run: lunamill update",
    ]);
    expect(lines("9.9.9")).toEqual([
      "{skip:Downloading Lunamill 9.9.9, which this repository names. This happens once.}",
      "{bad:✗} This repository names Lunamill 9.9.9, which is not released. Run: lunamill update",
    ]);
  });

  it("leaves its lines plain where standard error is not a terminal", () => {
    const { launcher, env } = machine({ FORCE_COLOR: "" });
    delete (env as Record<string, string | undefined>).FORCE_COLOR;

    const r = spawnSync("node", [launcher], {
      cwd: repository("banana"),
      encoding: "utf8",
      env,
    });

    expect(r.stderr.trim()).toBe(
      "✗ .lunamill/config.lock names Lunamill banana, which is not a release. Run: lunamill update",
    );
  });
});

// The hook's input, as Claude Code sends it on a Bash call.
const call = (command: string, cwd: string) =>
  JSON.stringify({ cwd, tool_input: { command } });

// Vitest loads what Node refuses, such as a type imported without `type`.
describe("the source, as Node loads it", () => {
  it("loads the file of every command", () => {
    const list = join(PACKAGE, "src/commands-list.mts");
    const files = [
      ...new Set(
        [...readFileSync(list, "utf8").matchAll(/import\("(\.[^"]+)"\)/g)].map(
          (m) => new URL(m[1]!, pathToFileURL(list)).href,
        ),
      ),
    ];
    expect(files.length).toBeGreaterThan(20);

    const r = spawnSync(
      "node",
      [
        "--input-type=module",
        "-e",
        `for (const f of ${JSON.stringify(files)}) await import(f)`,
      ],
      { encoding: "utf8" },
    );
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });
});

describe("lunamill guard", () => {
  let repo: string;

  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "factory-guard-"));
    execFileSync("git", ["init", "-q", "-b", "feature", repo]);
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  // A process of its own, as Claude Code starts the hook.
  it("blocks what the commit guard blocks", () => {
    const r = started(["guard"], {
      input: call("git push --force origin feature", repo),
    });

    expect(r.status).toBe(2);
    expect(r.stderr).toContain("Blocked by lunamill guard commit: force push");
  });

  it("blocks what the ticket-text guard blocks", async () => {
    const r = await factory(["guard"], {
      input: call('gh issue comment 5 --body "see /guides/<slug>/"', repo),
    });

    expect(r.status).toBe(2);
    expect(r.stderr).toContain("Blocked by lunamill guard ticket-text");
  });

  it("lets a call neither guard objects to through", async () => {
    const r = await factory(["guard"], { input: call("git status", repo) });

    expect(r.status).toBe(0);
    expect(r.stderr).toBe("");
  });
});

/** Every file under `dir`, relative to the package. */
function files(dir: string): string[] {
  return readdirSync(join(PACKAGE, dir)).flatMap((n) => {
    const path = join(PACKAGE, dir, n);
    return statSync(path).isDirectory()
      ? files(relative(PACKAGE, path))
      : [relative(PACKAGE, path)];
  });
}

describe("Lunamill's own files and messages", () => {
  // lunamill is installed once on a machine, so nothing it writes into a
  // repository, and nothing it prints, runs it through `npx`: there is no
  // copy in the repository for `npx --no-install` to find, and a bare
  // `npx factory` downloads another package of that name.
  it("name the command factory, never through npx", () => {
    const scanned = [
      ...files("skills"),
      ...files("agents"),
      ...files("src"),
      "rules.md",
      "review.md",
    ];
    const found: string[] = [];
    for (const f of scanned) {
      readFileSync(join(PACKAGE, f), "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (/\bnpx(\s+-\S+)*\s+factory\b/.test(line))
            found.push(`${f}:${i + 1}: ${line.trim()}`);
        });
    }

    expect(scanned.length).toBeGreaterThan(50);
    expect(found).toEqual([]);
  });
});

describe("the commands that ask questions", () => {
  it.each(["init", "remove"])(
    "%s says it needs a terminal when there is none, and changes nothing",
    async (command) => {
      const cwd = mkdtempSync(join(tmpdir(), "no-terminal-"));
      try {
        writeFileSync(join(cwd, "CLAUDE.md"), "@.lunamill/rules.md\n");
        const r = await factory([command], { cwd, input: "" });
        expect(r.status).toBe(1);
        expect(r.stdout).toBe(
          `lunamill ${command} asks its questions in a terminal: run it in one.\n`,
        );
        expect(readFileSync(join(cwd, "CLAUDE.md"), "utf8")).toBe(
          "@.lunamill/rules.md\n",
        );
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    },
  );
});

describe("a checkout an earlier release set up, under .claude/", () => {
  const MOVED = `✗ Lunamill's files are in .claude/, and Lunamill ${
    JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")).version
  } reads them from .lunamill/. Run: lunamill sync`;
  let repo: string;
  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), "old-layout-cli-"));
    mkdirSync(join(repo, ".git"));
    mkdirSync(join(repo, ".claude"));
    writeFileSync(
      join(repo, ".claude/lunamill.yaml"),
      "version: 1\nrepository: acme/web\n",
    );
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it.each([["init"], ["doctor"], ["sync", "--check"], ["config", "check"]])(
    "stops lunamill %s, says to run the sync, and writes nothing",
    async (...args) => {
      const r = await lunamill(args, {
        cwd: repo,
        env: { ...process.env, LUNAMILL_VERSION: "" },
      });
      expect(r.stderr.trim()).toBe(MOVED);
      expect(r.stdout).toBe("");
      expect(r.status).toBe(1);
      expect(
        readdirSync(repo, { recursive: true, encoding: "utf8" }).sort(),
      ).toEqual([".claude", ".claude/lunamill.yaml", ".git"]);
      expect(readFileSync(join(repo, ".claude/lunamill.yaml"), "utf8")).toBe(
        "version: 1\nrepository: acme/web\n",
      );
    },
  );
});
