// A repository whose config in effect says something of telemetry, for the
// tests of what may be recorded of it.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { writeSettings } from "./locked";
import { CODE_HOST_YAML } from "./settings-fixture";

/** The settings file of `acme/app` with these lines at its end. */
export const settingsWith = (telemetry: string): string =>
  `version: 1\nrepository: acme/app\n${CODE_HOST_YAML}\n${telemetry}`;

/** Writes the settings and the lock of the checkout at `root` with this
 * `telemetry`, as a file's own line or lines. */
export const setTelemetry = (root: string, telemetry: string): void =>
  writeSettings(root, settingsWith(telemetry));

/** Makes the config of the checkout at `root` one no command can read, by a
 * lock that is gone. */
export const loseLock = (root: string): void =>
  rmSync(join(root, ".lunamill/config.lock"));

/** What a command prints for a lock that is gone. */
export const LOST = ".lunamill/config.lock is missing. Run: lunamill sync";

const git = (cwd: string, ...args: string[]) =>
  execFileSync(
    "git",
    [
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.com",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd, stdio: "pipe" },
  );

/** A git repository at `root`, with this `telemetry` when it is given and
 * no config file otherwise. */
export function repositoryAt(root: string, telemetry?: string): string {
  mkdirSync(root, { recursive: true });
  git(root, "init", "-q");
  if (telemetry !== undefined) setTelemetry(root, telemetry);
  return root;
}

/** A worktree at `path` of the repository at `root`. */
export function worktreeOf(root: string, path: string): string {
  writeFileSync(join(root, "a.txt"), "a\n");
  git(root, "add", "a.txt");
  git(root, "commit", "-qm", "a");
  git(root, "worktree", "add", "-q", path);
  return path;
}
