// Records what a command did as events, and sends them. Never breaks a
// command: with no key it returns before it writes or opens anything, and
// any error is kept for `lunamill telemetry status` and not thrown.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  EventData,
  EventType,
  Stage,
  TelemetryEvent,
} from "@lunamill-ai/telemetry";
import { installedVersion } from "../lib/docs-page.mts";
import { RULES_FILE } from "../lib/layout.mts";
import { isSingleFile } from "../lib/package-root.mts";
import { send, type Sent } from "./send.mts";
import { markTaken } from "./sessions.mts";
import {
  apiUrl,
  checkoutSays,
  maySend,
  paused,
  spoolDir,
  stagesOnly,
  telemetryKey,
  type Says,
} from "./settings.mts";
import { Spool } from "./spool.mts";

type Env = Record<string, string | undefined>;

/** One event, before the envelope's own fields are filled in. An event
 * that states a fact GitHub records carries its own ID and time. */
export type Emitted<T extends EventType = EventType> = {
  id?: string;
  at?: string;
  type: T;
  data: EventData[T];
  repo?: string | null;
  ticket?: string | null;
  pr?: number | null;
  stage?: Stage | null;
  session?: string | null;
};

export type EmitDeps = {
  env: Env;
  cwd: string;
  now: () => number;
  fetch: typeof fetch;
  /** Send right away, or only add to the spool. */
  send: boolean;
  load: () => Promise<Telemetry>;
  /** What the config of the repository the events are about says; the
   * command's own checkout's when left out. */
  says?: Says;
};

type Telemetry = typeof import("@lunamill-ai/telemetry");

/** What to import for the telemetry package. Run as TypeScript from a
 * checkout, its source beside this one: the package's `dist/` is built only
 * on `npm ci`, so after a pull it can lack event types the source has, and
 * would refuse them. */
export function telemetryModule(
  from: string,
  exists: (path: string) => boolean = existsSync,
): string {
  if (from.endsWith(".mts")) {
    const source = new URL("../../packages/telemetry/src/index.mts", from);
    if (exists(fileURLToPath(source))) return source.href;
  }
  return "@lunamill-ai/telemetry";
}

// A single file holds only what an import names outright.
export const loadTelemetry = (): Promise<Telemetry> =>
  isSingleFile()
    ? import("@lunamill-ai/telemetry")
    : import(telemetryModule(import.meta.url));

const defaults = (): EmitDeps => ({
  env: process.env,
  cwd: process.cwd(),
  now: Date.now,
  fetch: globalThis.fetch,
  send: true,
  load: loadTelemetry,
});

/** The first line of what went wrong, short, without the key. */
function reasonOf(error: unknown, env: Env): string {
  const message = error instanceof Error ? error.message : String(error);
  const key = telemetryKey(env)?.key;
  const line = (message.split("\n")[0] ?? "").replace(/\.+$/, "");
  return (key ? line.split(key).join("[key]") : line).slice(0, 200);
}

/** Keeps why an event was not recorded, for `lunamill telemetry status`,
 * and returns it. Never throws. */
export function notRecorded(error: unknown, env: Env): string {
  const reason = reasonOf(error, env);
  try {
    const spool = new Spool(spoolDir(env));
    spool.saveState({ ...spool.state(), notRecorded: reason });
  } catch {
    // Nowhere to keep it.
  }
  return reason;
}

/** A short hash of the skill, agent and rules files the session ran with,
 * or null where there are none. */
export function skillsHash(cwd: string): string | null {
  const root = join(cwd, ".claude");
  const files: string[] = [];
  const add = (dir: string, pick: (name: string) => string | null) => {
    if (!existsSync(dir)) return;
    for (const name of readdirSync(dir).sort()) {
      const file = pick(name);
      if (file && existsSync(file)) files.push(file);
    }
  };
  add(join(root, "skills"), (n) => join(root, "skills", n, "SKILL.md"));
  add(join(root, "agents"), (n) =>
    n.endsWith(".md") ? join(root, "agents", n) : null,
  );
  const rules = join(cwd, RULES_FILE);
  if (existsSync(rules)) files.push(rules);
  if (files.length === 0) return null;
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(relative(cwd, file));
    hash.update("\0");
    hash.update(readFileSync(file));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}

/** The events as a repository with `telemetry.detail: stages` sends them:
 * no skill's or agent's run, and no request that says whose it is. */
const withoutRuns = (events: Emitted[]): Emitted[] =>
  events
    .filter((e) => e.type !== "run.started" && e.type !== "run.ended")
    .map((e) =>
      e.type === "session.request"
        ? {
            ...e,
            data: { ...(e.data as EventData["session.request"]), agent: null },
          }
        : e,
    );

/** Adds the events to the spool and sends what waits. Returns what the
 * send did, or null when telemetry is off, for this machine or in the
 * repository's config, or there is no key. */
export async function emit(
  events: Emitted | Emitted[],
  given: Partial<EmitDeps> = {},
): Promise<Sent | null> {
  const d = { ...defaults(), ...given };
  try {
    if (paused(d.env)) return null;
    const key = telemetryKey(d.env);
    if (!key) return null;
    const says = d.says ?? (await checkoutSays(d.env, d.cwd));
    if (!maySend(says)) return null;
    const all = Array.isArray(events) ? events : [events];
    const { SCHEMA_VERSION, validateEvent } = await d.load();
    const spool = new Spool(spoolDir(d.env));
    const version = installedVersion();
    const skills = skillsHash(d.cwd);
    const where = d.env.GITHUB_ACTIONS === "true" ? "cloud" : "local";
    let recorded = 0;
    let refused: string | null = null;
    const refusals = { ...spool.state().refused };
    for (const e of stagesOnly(says) ? withoutRuns(all) : all) {
      const checked = validateEvent({
        id: randomUUID(),
        v: SCHEMA_VERSION,
        at: new Date(d.now()).toISOString(),
        where,
        lunamill: version,
        skills,
        session: d.env.CLAUDE_CODE_SESSION_ID || null,
        ...e,
      } satisfies Partial<TelemetryEvent> & { type: EventType });
      if (checked.ok) {
        spool.add(checked.event, d.now());
        recorded++;
        delete refusals[e.type];
      } else {
        refused = `${e.type}: ${checked.reason}`;
        refusals[e.type] = reasonOf(refused, d.env);
      }
    }
    if (recorded > 0 || refused !== null)
      spool.saveState({
        ...spool.state(),
        refused: refusals,
        notRecorded: recorded > 0 ? null : spool.state().notRecorded,
      });
    if (!d.send) return null;
    const sent = await send({
      spool,
      url: apiUrl(d.env),
      key: key.key,
      version,
      now: d.now,
      fetch: d.fetch,
      taken: (events) => markTaken(d.env, events),
    });
    return refused !== null && sent.state !== "failed"
      ? {
          state: "failed",
          reason: refused,
          sent: sent.state === "sent" ? sent.events : 0,
        }
      : sent;
  } catch (error) {
    return { state: "failed", reason: notRecorded(error, d.env), sent: 0 };
  }
}
