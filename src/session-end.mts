// The SessionEnd hook's command, run as `lunamill session-end` in the
// background once the session has closed. It closes the session's window,
// sweeps the machine's quiet sessions, and makes the session's last send.
// Nobody reads its output, and a failure is never the person's.
import { branchDeps } from "./lib/default-branch.mts";
import { readInput } from "./lib/hook-input.mts";
import {
  endSession,
  findSession,
  freshRecord,
  sweep,
  type SendDeps,
} from "./telemetry/session-send.mts";
import {
  ensureRecord,
  touch,
  type SessionRecord,
} from "./telemetry/sessions.mts";
import type { Says } from "./telemetry/settings.mts";

type Env = Record<string, string | undefined>;

/** The session a hook's input names, and its transcript, or the session
 * the environment names where the input names none. */
export function hookSession(
  input: string,
  env: Env,
): { session: string; transcript: string | null } | null {
  let parsed: { session_id?: unknown; transcript_path?: unknown } = {};
  try {
    const value = JSON.parse(input) as unknown;
    if (value && typeof value === "object") parsed = value;
  } catch {
    // An input that is not JSON names nothing.
  }
  const session =
    typeof parsed.session_id === "string" && parsed.session_id
      ? parsed.session_id
      : env.CLAUDE_CODE_SESSION_ID || null;
  if (!session) return null;
  return {
    session,
    transcript:
      typeof parsed.transcript_path === "string" && parsed.transcript_path
        ? parsed.transcript_path
        : null,
  };
}

export type Deps = {
  env: Env;
  /** What the hook was given on standard input. */
  input: string;
  /** The settings' repository, or null. */
  repository: () => Promise<string | null>;
  now: () => Date;
  /** The checkout the hook runs in; the working directory when left out. */
  cwd?: string;
  /** A record for a session Lunamill has not seen. */
  fresh?: (
    session: string,
    o: { repo: string | null; now: string; transcript: string | null },
  ) => SessionRecord;
  send?: SendDeps & { now?: () => number; waitMs?: number };
};

/** Makes the session's record when it has none, touches it, notes in it what
 * its repository's config says of telemetry, and returns both, or null when
 * the input and the environment name no session. */
export async function recordOf(
  d: Deps,
): Promise<{ record: SessionRecord; says: Says } | null> {
  const named = hookSession(d.input, d.env);
  if (!named) return null;
  const repo = await d.repository().catch(() => null);
  const o = {
    repo,
    now: d.now().toISOString(),
    transcript: named.transcript,
  };
  const record = ensureRecord(
    d.env,
    d.fresh
      ? d.fresh(named.session, o)
      : freshRecord(named.session, { env: d.env, ...o }),
  );
  return findSession(d.env, touch(d.env, record, o.now), {
    now: o.now,
    cwd: d.cwd,
  });
}

export async function main(d: Deps): Promise<number> {
  try {
    const own = await recordOf(d);
    if (!own) return 0;
    const { record, says } = own;
    // Only this sweep reads a session again after runs are read
    // differently: it runs in the background, so no command waits on it.
    await sweep(d.env, record.session, { ...d.send, reread: true });
    await endSession(record, d.env, { waitMs: 5000, ...d.send, says });
  } catch {
    // Nothing is shown, and the next command's sweep tries again.
  }
  return 0;
}

/** `lunamill session-end`. */
export async function run(): Promise<number> {
  const dir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  try {
    process.chdir(dir);
  } catch {
    return 0;
  }
  return main({
    env: process.env,
    input: await readInput().catch(() => ""),
    repository: () => branchDeps(dir).repository(),
    now: () => new Date(),
  });
}
