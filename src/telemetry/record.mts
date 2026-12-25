// The events Lunamill's own commands record, each from what the command
// already knows. Each returns quietly when telemetry is off, on this machine
// or in the repository's config, or there is no key, before reading anything
// of the code host's or the ticket system's.
import type { Stage } from "@lunamill-ai/telemetry";
import type { CodeHost } from "../code-host/types.mts";
import type { Tickets, Key } from "../tickets/types.mts";
import {
  emit,
  loadTelemetry,
  notRecorded,
  type EmitDeps,
  type Emitted,
} from "./emit.mts";
import { pullEvents, readPull } from "./pulls.mts";
import { readyEvents } from "./ticket-states.mts";
import { checkoutSays, maySend, paused, telemetryKey } from "./settings.mts";

type Env = Record<string, string | undefined>;

/** Whether this machine records events at all: the cheap check before
 * reading transcripts. What it may record of a repository is that
 * repository's to say. */
export const recording = (env: Env): boolean =>
  !paused(env) && telemetryKey(env) !== null;

/** Whether an event about the repository the command runs in would be
 * recorded: the check before reading from its code host. */
export const recordingHere = async (
  env: Env,
  { cwd }: Pick<Partial<EmitDeps>, "cwd"> = {},
): Promise<boolean> => recording(env) && maySend(await checkoutSays(env, cwd));

/** Where an event belongs. */
export type Place = {
  repo: string | null;
  ticket?: string | null;
  pr?: number | null;
  stage?: Stage | null;
};

/** One event about the ticket or pull request in front of a command. */
export async function record(
  event: Emitted,
  env: Env,
  deps: Partial<EmitDeps> = {},
): Promise<void> {
  try {
    if (!recording(env)) return;
    await emit(event, { env, ...deps });
  } catch (error) {
    notRecorded(error, env);
  }
}

/** Reads pull request `n` as the code host records it, with the person's
 * sign-in, and queues its states and CI runs. A command calls it after it
 * acts on the pull request, in place of an event from its own clock. A
 * read that fails is kept for `lunamill telemetry status`, and never
 * printed or thrown. */
export async function recordPull(
  host: CodeHost,
  repo: string,
  n: number,
  env: Env,
  deps: Partial<EmitDeps> = {},
): Promise<void> {
  try {
    if (!(await recordingHere(env, deps))) return;
    const ids = await (deps.load ?? loadTelemetry)();
    const events = pullEvents(await readPull(host, n), { repo, ids });
    await emit(events, { env, ...deps });
  } catch (error) {
    notRecorded(error, env);
  }
}

/** Reads ticket `key`'s moves to the board's Ready columns, with the
 * person's sign-in, and queues one move to Ready for each. Returns false
 * where the ticket system keeps no record of board moves, for the command
 * to send as it did before. */
export async function recordReadyMoves(
  tickets: Tickets,
  o: {
    repo: string;
    key: Key;
    label: string;
    columns: readonly string[];
    since: Date;
    env: Env;
  },
  deps: Partial<EmitDeps> = {},
): Promise<boolean> {
  if (!tickets.readyMoves) return false;
  try {
    if (!(await recordingHere(o.env, deps))) return true;
    const ids = await (deps.load ?? loadTelemetry)();
    const moves = await tickets.readyMoves({
      label: o.label,
      since: o.since,
      columns: o.columns,
      keys: [o.key],
    });
    if (moves.length > 0)
      await emit(readyEvents(moves, { repo: o.repo, ids }), {
        env: o.env,
        ...deps,
      });
  } catch (error) {
    notRecorded(error, o.env);
  }
  return true;
}
