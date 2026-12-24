// Lunamill's record of each session on this machine, in its state folder
// beside the queue: when it first saw the session, where its transcript
// and its clock are, and which of its events the app has taken. A command
// or a sweep that closes a session's window holds its lock.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { spoolDir } from "./settings.mts";

type Env = Record<string, string | undefined>;

export type SessionRecord = {
  session: string;
  /** The session's own transcript, or null where it was not found. */
  transcript: string | null;
  /** The repository's main checkout. */
  root: string;
  /** The repository as the code host names it, or null. */
  repo: string | null;
  /** The session's clock file. */
  clock: string;
  firstSeen: string;
  /** The `id` of each event the app has taken. */
  taken: string[];
  /** When its transcripts were last written as of a sweep after which the
   * app had taken everything. */
  sweptAt?: number | null;
  /** Each reading of runs that has swept it since then, as `runsReading`
   * gives them. */
  sweptWith?: string[];
  /** The sessions its agents that work for a ticket are sent as. */
  agentSessions?: string[];
};

/** A lock older than this was left by a closer that died. */
const STALE_LOCK_MS = 10 * 60_000;

export const recordsDir = (env: Env) => join(spoolDir(env), "sessions");

const nameOf = (session: string) => session.replace(/[^A-Za-z0-9_.-]/g, "_");
const recordPath = (env: Env, session: string) =>
  join(recordsDir(env), `${nameOf(session)}.json`);

export function readRecord(env: Env, session: string): SessionRecord | null {
  try {
    const r = JSON.parse(
      readFileSync(recordPath(env, session), "utf8"),
    ) as SessionRecord;
    if (typeof r.session !== "string" || Number.isNaN(Date.parse(r.firstSeen)))
      return null;
    const { sweptWith, ...rest } = r;
    return {
      ...rest,
      taken: Array.isArray(r.taken) ? r.taken : [],
      ...(Array.isArray(sweptWith)
        ? { sweptWith: sweptWith.filter((s) => typeof s === "string") }
        : {}),
    };
  } catch {
    return null;
  }
}

export function writeRecord(env: Env, record: SessionRecord): void {
  mkdirSync(recordsDir(env), { recursive: true, mode: 0o700 });
  const path = recordPath(env, record.session);
  writeFileSync(`${path}.tmp`, JSON.stringify(record), { mode: 0o600 });
  renameSync(`${path}.tmp`, path);
}

/** The session's record, made now with `fresh` when it has none. */
export function ensureRecord(env: Env, fresh: SessionRecord): SessionRecord {
  const found = readRecord(env, fresh.session);
  if (found) {
    // A command can fill in what the hook could not tell.
    const filled = {
      ...found,
      transcript: found.transcript ?? fresh.transcript,
      repo: found.repo ?? fresh.repo,
    };
    if (filled.transcript !== found.transcript || filled.repo !== found.repo)
      writeRecord(env, filled);
    return filled;
  }
  writeRecord(env, fresh);
  return fresh;
}

export function removeRecord(env: Env, session: string): void {
  rmSync(recordPath(env, session), { force: true });
}

/** Every session with a record on this machine. */
export function listRecords(env: Env): SessionRecord[] {
  let names: string[];
  try {
    names = readdirSync(recordsDir(env)).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  return names
    .map((n) => readRecord(env, n.slice(0, -".json".length)))
    .filter((r): r is SessionRecord => r !== null);
}

/** The session's record, or, for a session an agent is sent as, the record
 * of the session that started the agent. */
const recordFor = (env: Env, session: string): SessionRecord | null =>
  readRecord(env, session) ??
  listRecords(env).find((r) => r.agentSessions?.includes(session)) ??
  null;

/** Marks each event the app took in its session's record. */
export function markTaken(
  env: Env,
  events: { id: string; session: string | null }[],
): void {
  const bySession = new Map<string, string[]>();
  for (const e of events)
    if (e.session)
      bySession.set(e.session, [...(bySession.get(e.session) ?? []), e.id]);
  for (const [session, ids] of bySession) {
    const r = recordFor(env, session);
    if (!r) continue;
    const taken = new Set(r.taken);
    const before = taken.size;
    for (const id of ids) taken.add(id);
    if (taken.size > before) writeRecord(env, { ...r, taken: [...taken] });
  }
}

/** Runs `fn` holding the session's lock, waiting up to `waitMs` for
 * another closer to let it go, or returns null when it does not. A lock
 * older than 10 minutes is taken over. */
export async function withLock<T>(
  env: Env,
  session: string,
  fn: () => Promise<T> | T,
  o: { waitMs?: number; now?: () => number } = {},
): Promise<T | null> {
  const now = o.now ?? Date.now;
  mkdirSync(recordsDir(env), { recursive: true, mode: 0o700 });
  const lock = join(recordsDir(env), `${nameOf(session)}.lock`);
  const until = Date.now() + (o.waitMs ?? 0);
  for (;;) {
    try {
      writeFileSync(lock, String(process.pid), { flag: "wx" });
      break;
    } catch {
      const age = existsSync(lock) ? now() - statSync(lock).mtimeMs : Infinity;
      if (age > STALE_LOCK_MS) {
        writeFileSync(lock, String(process.pid));
        break;
      }
      if (Date.now() >= until) return null;
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(lock, { force: true });
  }
}
