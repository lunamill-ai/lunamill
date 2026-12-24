// Builds Lunamill as a single file for each system and processor, with Bun,
// into build/:
//
//   node scripts/build-binary.mts [--version X.Y.Z] [--targets linux-x64,...]
//   node scripts/build-binary.mts --finish [--version X.Y.Z]
//
// The first writes build/lunamill-OS-ARCH for each target, all four by
// default, holding the package's own files under the version given, or
// package.json's. The second, once every file is there and signed, writes
// build/SHA256SUMS over them and build/install.sh with its version.
//
// It runs the Bun `.bun-version` names and no other, so what a release
// ships is what CI checked.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BUILD = join(ROOT, "build");
export const TARGETS = [
  "darwin-arm64",
  "darwin-x64",
  "linux-arm64",
  "linux-x64",
];
/** The entry of `files` in package.json a single file has no use for: the
 * launcher that runs a checkout's source under Node. */
const NOT_EMBEDDED = ["bin"];

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

/** Every file under `path`, from the package's root, or `path` itself. */
function filesUnder(path: string): string[] {
  const at = join(ROOT, path);
  if (!statSync(at).isDirectory()) return [path];
  return readdirSync(at)
    .sort()
    .flatMap((name) => filesUnder(`${path}/${name}`));
}

/** The text of each file a single file holds, by its path in the package:
 * what `files` in package.json lists, package.json under `version`, and
 * axe-core's script, which `site compare` runs in a page. */
export function embeddedFiles(version: string): Record<string, string> {
  const manifest = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const files: Record<string, string> = {
    "package.json": `${JSON.stringify({ ...manifest, version }, null, 2)}\n`,
  };
  for (const entry of manifest.files as string[]) {
    if (NOT_EMBEDDED.includes(entry)) continue;
    for (const path of filesUnder(entry))
      files[path] = readFileSync(join(ROOT, path), "utf8");
  }
  files["node_modules/axe-core/axe.min.js"] = readFileSync(
    createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
    "utf8",
  );
  return files;
}

function option(argv: string[], name: string): string | null {
  const at = argv.indexOf(name);
  return at >= 0 ? (argv[at + 1] ?? fail(`${name} needs a value`)) : null;
}

function build(version: string, targets: string[]): void {
  const pinned = readFileSync(join(ROOT, ".bun-version"), "utf8").trim();
  let bun: string;
  try {
    bun = execFileSync("bun", ["--version"], { encoding: "utf8" }).trim();
  } catch {
    fail(`The build needs Bun ${pinned}, and there is no bun on the PATH.`);
  }
  if (bun !== pinned)
    fail(
      `The build needs Bun ${pinned}, which .bun-version names, and bun on the PATH is ${bun}.`,
    );

  mkdirSync(BUILD, { recursive: true });
  writeFileSync(
    join(BUILD, "embedded.mts"),
    `export const FILES: Record<string, string> = ${JSON.stringify(embeddedFiles(version), null, 1)};\n`,
  );
  // The files are handed over before anything that reads one is loaded.
  writeFileSync(
    join(BUILD, "entry.mts"),
    [
      'import { embed } from "../src/lib/package-root.mts";',
      'import { FILES } from "./embedded.mts";',
      "embed(FILES);",
      'const { start } = await import("../src/main.mts");',
      "await start();",
      "",
    ].join("\n"),
  );
  for (const target of targets) {
    execFileSync(
      "bun",
      [
        "build",
        "--compile",
        // A repository's own .env and bunfig.toml are not Lunamill's to read.
        "--no-compile-autoload-dotenv",
        "--no-compile-autoload-bunfig",
        `--target=bun-${target}`,
        join(BUILD, "entry.mts"),
        "--outfile",
        join(BUILD, `lunamill-${target}`),
      ],
      { cwd: ROOT, stdio: "inherit" },
    );
  }
}

/** `SHA256SUMS` over the built files in `dir`, as `sha256sum` writes it,
 * and `install.sh` with its version. */
export function finish(version: string, dir: string = BUILD): void {
  const names = readdirSync(dir)
    .filter((name) => /^lunamill-[a-z0-9]+-[a-z0-9]+$/.test(name))
    .sort();
  if (names.length === 0) fail(`${dir} holds no built file to finish.`);
  writeFileSync(
    join(dir, "SHA256SUMS"),
    names
      .map(
        (name) =>
          `${createHash("sha256")
            .update(readFileSync(join(dir, name)))
            .digest("hex")}  ${name}\n`,
      )
      .join(""),
  );
  writeFileSync(
    join(dir, "install.sh"),
    readFileSync(join(ROOT, "scripts", "install.sh"), "utf8").replace(
      "VERSION=__VERSION__",
      `VERSION=${version}`,
    ),
  );
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const argv = process.argv.slice(2);
  const version =
    option(argv, "--version") ??
    (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"))
      .version as string);
  if (argv.includes("--finish")) finish(version);
  else {
    const targets = option(argv, "--targets")?.split(",") ?? TARGETS;
    const unknown = targets.filter((t) => !TARGETS.includes(t));
    if (unknown.length)
      fail(
        `No target ${unknown.join(", ")}. The targets are ${TARGETS.join(", ")}.`,
      );
    build(version, targets);
  }
}
