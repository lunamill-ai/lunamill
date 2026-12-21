// The proof the single file works outside the repository it is developed
// in: builds this machine's file, as a release would, and runs it in an
// empty repository in a temporary folder, with a cache of its own.
//
//   npm run binary-check
//   node tests/binary-check.mts --file build/lunamill-linux-x64 --version 1.2.3
//
// With --file it builds nothing, and checks the file a release built, which
// must print --version's version.
//
// It fails when a command exits non-zero, when the sync wrote no skill or
// either workflow file, when it left a package.json or node_modules in the
// repository, when a hook entry does not run the machine's lunamill, or
// when a file the single file holds names the repository lunamill was drawn
// out of (`host-names.mts`). That last check stands between the build and a
// release.
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { embeddedFiles } from "../scripts/build-binary.mts";
import { hostWordsIn } from "./host-names.mts";
import { CODE_HOST_YAML } from "./settings-fixture.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));

function option(name: string): string | null {
  const at = process.argv.indexOf(name);
  return at >= 0 ? (process.argv[at + 1] ?? null) : null;
}
const version = option("--version") ?? "1.2.3";
const given = option("--file");

const REPOSITORY = "your-name/your-repo";

/** The shortest settings file the configuration page gives. */
const SETTINGS = `version: 1\nrepository: ${REPOSITORY}\n${CODE_HOST_YAML}\n`;

function fail(message: string): never {
  console.error(`binary-check failed: ${message}`);
  process.exit(1);
}

const dir = mkdtempSync(join(tmpdir(), "lunamill-binary-"));
/** Nothing here reads a version or a checkout the machine names, sends an
 * event, or unpacks into the machine's own cache. */
const env = { ...process.env };
for (const name of [
  "LUNAMILL_SOURCE",
  "LUNAMILL_VERSION",
  "LUNAMILL_INSTALLED_VERSION",
  "LUNAMILL_HANDOFF",
  "DO_NOT_TRACK",
])
  delete env[name];
env.LUNAMILL_TELEMETRY = "off";
env.XDG_CACHE_HOME = join(dir, "cache");

/** Runs a command to its end, printing it and what it printed, and gives
 * its output. It stops the check when the command exits with anything but
 * `expected`. */
function run(
  cmd: string,
  args: string[],
  cwd: string,
  o: { expected?: number; input?: string; env?: NodeJS.ProcessEnv } = {},
): string {
  console.log(`$ ${[cmd, ...args].join(" ")}`);
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: o.env ?? env,
    input: o.input ?? "",
  });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  if (out.trim()) console.log(out.trimEnd());
  if (r.status !== (o.expected ?? 0))
    fail(
      `${[cmd, ...args].join(" ")} exited ${r.status ?? r.signal ?? r.error?.message}, not ${o.expected ?? 0}`,
    );
  return out;
}

try {
  let factory: string;
  if (given) factory = resolve(given);
  else {
    const target = `${process.platform}-${process.arch}`;
    execFileSync(
      process.execPath,
      ["scripts/build-binary.mts", "--version", version, "--targets", target],
      { cwd: PACKAGE, stdio: "inherit" },
    );
    factory = join(PACKAGE, "build", `lunamill-${target}`);
  }
  // Outside any repository, as a person runs it once it is installed.
  const printed = run(factory, ["--version"], dir);
  if (printed !== `${version}\n`)
    fail(`--version printed ${JSON.stringify(printed)}, not ${version}`);
  if (!run(factory, [], dir, { expected: 2 }).includes("sync [--check]"))
    fail("lunamill with no command did not print its commands");
  const repo = join(dir, "scratch");
  mkdirSync(join(repo, ".lunamill"), { recursive: true });
  run("git", ["init", "-q"], repo);
  // The remote the settings name, and its default branch, as a clone has
  // them: the sync reads the default branch from that remote.
  run(
    "git",
    ["remote", "add", "origin", `https://github.com/${REPOSITORY}`],
    repo,
  );
  run(
    "git",
    ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"],
    repo,
  );
  writeFileSync(join(repo, ".lunamill/config.yaml"), SETTINGS);

  for (const args of [
    ["sync"],
    ["sync", "--check"],
    ["config", "check"],
    ["plugins"],
  ])
    run(factory, args, repo);
  // With no terminal it asks nothing, and loads what the single file must
  // not start by loading: the poller's module.
  if (
    !run(factory, ["init"], repo, { expected: 1 }).includes(
      "asks its questions in a terminal",
    )
  )
    fail("lunamill init did not stop for want of a terminal");
  // A session's hook, with the input it is given for a shell command.
  run(factory, ["guard"], repo, {
    input: JSON.stringify({
      tool_name: "Bash",
      tool_input: { command: "ls" },
      cwd: repo,
    }),
  });
  // The telemetry package, which the single file holds in itself: with a
  // key, the status loads it, and sends nothing.
  const status = run(factory, ["telemetry", "status"], repo, {
    env: {
      ...env,
      LUNAMILL_TELEMETRY: "",
      LUNAMILL_TELEMETRY_TOKEN: "lmk_binary_check",
      LUNAMILL_TELEMETRY_URL: "http://127.0.0.1:9",
    },
  });
  if (!status.startsWith("On: sending to http://127.0.0.1:9"))
    fail("the single file could not load the telemetry package");
  for (const left of ["package.json", "node_modules", ".github/actions"])
    if (existsSync(join(repo, left)))
      fail(`the sync left ${left} in the repository`);
  for (const file of ["lunamill.yml", "lunamill-review.yml"])
    if (!existsSync(join(repo, ".github/workflows", file)))
      fail(`the sync wrote no .github/workflows/${file}`);

  const named = Object.entries(embeddedFiles(version)).flatMap(([file, text]) =>
    hostWordsIn(text, file).map((line) => `${file}: ${line}`),
  );
  if (named.length > 0)
    fail(
      `the single file names the repository it was drawn out of:\n${named.join("\n")}`,
    );

  const unpacked = join(dir, "cache/lunamill/versions", version, "package");
  if (!existsSync(join(unpacked, "settings.schema.json")))
    fail(`the single file unpacked no settings.schema.json to ${unpacked}`);

  const skills = join(repo, ".claude/skills");
  const written = existsSync(skills)
    ? readdirSync(skills).filter((s) => existsSync(join(skills, s, "SKILL.md")))
    : [];
  if (written.length === 0) fail("the sync wrote no skill");

  const hooks = JSON.parse(
    readFileSync(join(repo, ".claude/settings.json"), "utf8"),
  ).hooks as Record<string, { hooks: { command: string }[] }[]>;
  const commands = Object.values(hooks).flatMap((groups) =>
    groups.flatMap((g) => g.hooks.map((h) => h.command)),
  );
  const outside = commands.filter(
    (c) => !/(^|; |\| )(nohup )?lunamill [a-z]/.test(c),
  );
  if (commands.length !== 8 || outside.length > 0)
    fail(
      `a hook entry does not run the machine's lunamill: ${outside.join("; ")}`,
    );

  const claude = readdirSync(join(repo, ".claude")).sort();
  if (claude.join(" ") !== "agents settings.json skills")
    fail(`the sync wrote ${claude.join(", ")} under .claude/`);
  for (const file of ["config.yaml", "config.lock", "rules.md"])
    if (!existsSync(join(repo, ".lunamill", file)))
      fail(`the sync wrote no .lunamill/${file}`);

  // A checkout an earlier release set up: the sync moves its files. Its
  // lock names this version, as the update's sync is told to run it.
  const old = join(dir, "old");
  mkdirSync(join(old, ".claude/lunamill"), { recursive: true });
  run("git", ["init", "-q"], old);
  for (const args of [
    ["remote", "add", "origin", `https://github.com/${REPOSITORY}`],
    ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"],
  ])
    run("git", args, old);
  writeFileSync(join(old, ".claude/lunamill.yaml"), SETTINGS);
  writeFileSync(join(old, ".claude/lunamill.lock"), `version: ${version}\n`);
  writeFileSync(join(old, ".claude/lunamill/rules.md"), "rules\n");
  writeFileSync(
    join(old, "CLAUDE.md"),
    "# Ours\n\n@.claude/lunamill/rules.md\n",
  );
  const moved = run(factory, ["sync"], old);
  if (!moved.includes("moved .claude/lunamill.yaml → .lunamill/config.yaml"))
    fail(`the sync did not move an old checkout's config:\n${moved}`);
  if (existsSync(join(old, ".claude/lunamill.yaml")))
    fail("the sync left .claude/lunamill.yaml");
  if (
    !readFileSync(join(old, "CLAUDE.md"), "utf8").includes(
      "@.lunamill/rules.md",
    )
  )
    fail("the sync did not rewrite CLAUDE.md's import line");
  run(factory, ["sync", "--check"], old);

  console.log(
    `binary-check passed: ${written.length} skills, ${commands.length} hook entries, and an old checkout moved`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
