// Where telemetry goes and whether it may: hidden until telemetry is
// released, and only for a machine or a run that holds an ingest key. No key,
// no send: without one nothing is written or sent, so a fresh install does
// nothing at all.
import { homedir } from "node:os";
import { join } from "node:path";
import { hasEntry, keptText, readCredential } from "../lib/credentials.mts";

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
