// An event's ID made from the fact it states, so the same fact sent twice,
// by two runs, two commands, or a machine and a job, is stored once. The
// server makes the same IDs to tell such an event from one an older
// Lunamill sent with a random ID.
import { createHash } from "node:crypto";

/** The namespace of every fact's ID. Never changed: a new one would store
 * every fact again. */
const NAMESPACE = "3f1c8a52-7d4e-4b9a-a6c2-5e0d9b7f2c14";

/** A name-based UUID, version 5 (SHA-1), as RFC 9562 makes it. */
export function uuidV5(namespace: string, name: string): string {
  const hash = createHash("sha1")
    .update(Buffer.from(namespace.replaceAll("-", ""), "hex"))
    .update(name, "utf8")
    .digest();
  hash[6] = (hash[6]! & 0x0f) | 0x50;
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const factId = (name: string) => uuidV5(NAMESPACE, name);
const iso = (at: string) => new Date(at).toISOString();

/** Where a ticket's rollups live: a key written `owner/name#N` belongs to
 * that repository as `N`, whichever repository its event came from. */
export function homeOf(
  repo: string,
  ticket: string,
): { repo: string; ticket: string } {
  const foreign = /^([\w.-]+\/[\w.-]+)#([1-9]\d*)$/.exec(ticket);
  return foreign
    ? { repo: foreign[1]!, ticket: foreign[2]! }
    : { repo, ticket };
}

/** A ticket's state. Its name has no leading word, unlike every later
 * kind: changing it would store every stored state again. */
export const ticketStateId = (
  type: string,
  home: string | null,
  key: string,
  state: string,
  at: string,
) => factId(`${type}:${home ?? ""}#${key}|${state}|${iso(at)}`);

export const pullStateId = (
  repo: string,
  pr: number,
  state: string,
  at: string,
) => factId(`pr:${repo}#${pr}|${state}|${iso(at)}`);

/** One attempt of one workflow run. `run` is GitHub's ID for the run, not
 * its run number, which each workflow counts for itself. */
export const ciRunId = (repo: string, run: number, attempt: number) =>
  factId(`ci.run:${repo}|${run}|${attempt}`);

/** A ticket's move to Ready, from the event's own `repo` and `ticket`. */
export function readyId(repo: string, ticket: string, at: string): string {
  const home = homeOf(repo, ticket);
  return factId(`ready:${home.repo}#${home.ticket}|${iso(at)}`);
}

/** One request to a model, by Claude Code's ID for it: the entry's
 * `requestId`, or failing that its message's ID, or the entry's own. Never
 * the session, whose fork repeats the request under another ID. */
export function requestId(of: {
  requestId?: string;
  message?: string;
  entry?: string;
}): string {
  const name = of.requestId
    ? `request:${of.requestId}`
    : of.message
      ? `request:message:${of.message}`
      : `request:entry:${of.entry ?? ""}`;
  return factId(name);
}

/** One stretch of a session's working time. */
export const workingId = (session: string, start: string, at: string) =>
  factId(`working:${session}|${iso(start)}|${iso(at)}`);

/** The session an agent is sent as when it works for a ticket of its own,
 * from its session's ID and its run's. */
export const agentSessionId = (session: string, run: string) =>
  factId(`agent-session:${session}|${run}`);

/** One window of what a session worked on, closed once. */
export const workId = (session: string, start: string) =>
  factId(`work:${session}|${iso(start)}`);

/** A skill's or an agent's run, by the ID of the call that started it. */
export const runStartedId = (run: string) => factId(`run:${run}`);

/** One end of a run: a run that ends again later has another. */
export const runEndedId = (run: string, at: string) =>
  factId(`run.ended:${run}|${iso(at)}`);
