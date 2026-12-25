// Where telemetry goes and whether it may: hidden until telemetry is
// released, and only for a machine or a run that holds an ingest key. No key,
// no send: without one nothing is written or sent, so a fresh install does
// nothing at all. A repository's `telemetry` can only turn it off.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Detail } from "../config.mts";
import { hasEntry, keptText, readCredential } from "../lib/credentials.mts";
import { CONFIG_FILE } from "../lib/layout.mts";

type Env = Record<string, string | undefined>;

export const DEFAULT_API = "https://api.lunamill.ai";

/** The key's name, in the environment of a cloud run and in the
 * credentials file on a machine. */
export const KEY_NAME = "LUNAMILL_TELEMETRY_TOKEN";

/** The credentials file's entry for keys, filed by the API's host. */
export const KEY_TOOL = "telemetry";

/** When the machine signed in, kept beside its key in that entry. */
export const SIGNED_IN = "signed-in";

/** Where a person sees their usage. */
export const DASHBOARD = "https://app.lunamill.ai";

/** Where a person revokes a key, a machine's or that of builds in the
 * cloud. */
export const MACHINES_PAGE = `${DASHBOARD}/machines`;

/** The API's address, without a trailing slash. */
export function apiUrl(env: Env): string {
  return (env.LUNAMILL_TELEMETRY_URL?.trim() || DEFAULT_API).replace(
    /\/+$/,
    "",
  );
}

/** The API's host, as the credentials file files its key. */
export const apiHost = (env: Env) => new URL(apiUrl(env)).host;

const OFF = new Set(["0", "off", "false", "no"]);

/** Why telemetry is off in this environment, or null when it is not. */
export function turnedOff(env: Env): string | null {
  const dnt = env.DO_NOT_TRACK?.trim().toLowerCase();
  if (dnt && !OFF.has(dnt)) return "DO_NOT_TRACK is set";
  const own = env.LUNAMILL_TELEMETRY?.trim().toLowerCase();
  if (own && OFF.has(own)) return `LUNAMILL_TELEMETRY is ${own}`;
  return null;
}

/** Whether telemetry is paused for a command run with `env`. The process's
 * own environment can turn it off too, as the test runner's does. */
export const paused = (env: Env): boolean =>
  turnedOff(process.env) !== null || turnedOff(env) !== null;

/** What a checkout's config says of telemetry: nothing where Lunamill is not
 * set up, and why where the config can't be read. */
export type Says =
  | { state: "none" }
  | { state: "on"; detail: Detail }
  | { state: "off" }
  | { state: "unreadable"; reason: string };

type Config = typeof import("../config.mts");

/** What the config at a root says of telemetry. Never throws. */
async function saysAt(env: Env, root: (c: Config) => string): Promise<Says> {
  try {
    // Imported here, so a machine with no key loads none of it.
    const config = await import("../config.mts");
    const at = root(config);
    if (
      !env.LUNAMILL_LOCK &&
      !env.LUNAMILL_CONFIG &&
      !existsSync(join(at, CONFIG_FILE))
    )
      return { state: "none" };
    const { telemetry } = await config.loadSettings(
      config.defaultDeps(at, env),
    );
    return telemetry.enabled
      ? { state: "on", detail: telemetry.detail }
      : { state: "off" };
  } catch (error) {
    return {
      state: "unreadable",
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

/** What the config of the checkout a command runs in says of telemetry, read
 * as the command reads it. */
export const checkoutSays = (
  env: Env,
  cwd: string = process.cwd(),
): Promise<Says> => saysAt(env, (config) => config.repoRoot(cwd));

/** What the config of the repository whose checkout is at `root` says of
 * telemetry. LUNAMILL_LOCK and LUNAMILL_CONFIG are not read: they name the
 * config of the checkout the command runs in. */
export const repositorySays = (env: Env, root: string): Promise<Says> =>
  saysAt(
    { ...env, LUNAMILL_LOCK: undefined, LUNAMILL_CONFIG: undefined },
    () => root,
  );

/** Whether an event about the repository may be recorded. */
export const maySend = (says: Says): boolean =>
  says.state === "on" || says.state === "none";

/** Whether no skill or agent of the repository's may be named. */
export const stagesOnly = (says: Says): boolean =>
  says.state === "on" && says.detail === "stages";

export type Key = { key: string; source: "env" | "file" };

/** The ingest key, or null when there is none or it cannot be read. */
export function telemetryKey(env: Env): Key | null {
  try {
    const found = readCredential({
      tool: KEY_TOOL,
      site: apiHost(env),
      names: [KEY_NAME],
      env,
    });
    return found.state === "found"
      ? { key: found.values[KEY_NAME]!, source: found.source }
      : null;
  } catch {
    return null;
  }
}

/** When `lunamill login` got the key this machine sends with, or null for a
 * key with no such moment: one from the environment, or one kept before
 * the moment was. */
export function signInAt(env: Env): string | null {
  if (telemetryKey(env)?.source !== "file") return null;
  const at = keptText({
    tool: KEY_TOOL,
    site: apiHost(env),
    name: SIGNED_IN,
    env,
  });
  return at !== null && !Number.isNaN(Date.parse(at)) ? at : null;
}

/** Whether the credentials file holds a key; null when that cannot be
 * told. */
export function signedIn(env: Env): boolean | null {
  try {
    return hasEntry(KEY_TOOL, apiHost(env), env);
  } catch {
    return null;
  }
}

/** Where unsent events wait: Lunamill's state folder on a machine. */
export function spoolDir(env: Env): string {
  if (env.LUNAMILL_TELEMETRY_SPOOL?.trim())
    return env.LUNAMILL_TELEMETRY_SPOOL.trim();
  const base = env.XDG_STATE_HOME?.trim() || join(homedir(), ".local", "state");
  return join(base, "lunamill", "telemetry");
}

/** Whether this machine sends its own usage, as `lunamill telemetry
 * status` reports "On": it holds a key, and nothing turns telemetry off. */
export const telemetryOn = (env: Env): boolean =>
  turnedOff(env) === null && telemetryKey(env) !== null;
