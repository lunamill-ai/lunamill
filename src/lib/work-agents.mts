// Which ticket each agent of a session works for, when a session refines
// several at once. `lunamill guard agent` records an agent before it starts,
// by the ID of the call that starts it; the cost notes, the reviewer rows,
// and telemetry read it. It is kept beside the session's clock and written
// under the session's lock, as the clock is.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  clockPath,
  keyHere,
  keyThere,
  sessionFiles,
  type SessionFiles,
} from "./clock.mts";

/** The agent that refines one ticket of several. */
export const READER = "lunamill-ticket-reader";

export type WorkAgent = {
  ticket: string;
  /** Its agent type, such as `lunamill-ticket-reader`. */
  type: string;
  /** When it was recorded. */
  at: string;
  /** Where its window starts. */
  from: string;
  /** Where its ticket's next cost note measures it from. */
  costFrom: string;
};

/** Each agent, by the ID of the call that started it. */
export type WorkAgents = Record<string, WorkAgent>;

export const newAgent = (
  ticket: string,
  type: string,
  at: string,
): WorkAgent => ({ ticket, type, at, from: at, costFrom: at });

/** The file beside the session's clock at `clock`. */
export const agentsPath = (clock: string, session: string) =>
  join(dirname(clock), `work-agents-${session}`);

/** The file's agents; none when it is not there or cannot be read. */
export function readAgentsAt(path: string): WorkAgents {
  if (!existsSync(path)) return {};
  try {
    const read = JSON.parse(readFileSync(path, "utf8")) as unknown;
    return read && typeof read === "object" ? (read as WorkAgents) : {};
  } catch {
    return {};
  }
}

export function writeAgentsAt(path: string, agents: WorkAgents): void {
  writeFileSync(path, JSON.stringify(agents));
}

/** The agents with each ticket's key as `key` writes it. */
const keyed = (agents: WorkAgents, key: (ticket: string) => string) =>
  Object.fromEntries(
    Object.entries(agents).map(([run, a]) => [
      run,
      { ...a, ticket: key(a.ticket) },
    ]),
  );

const pathOf = (session: string) => agentsPath(clockPath(session), session);

/** The session's agents, their tickets' keys as this checkout writes them. */
export function readAgents(session: string): WorkAgents {
  const files: SessionFiles = sessionFiles();
  return keyed(readAgentsAt(pathOf(session)), (k) => keyHere(files, k)!);
}

export function writeAgents(session: string, agents: WorkAgents): void {
  const files = sessionFiles();
  writeAgentsAt(
    pathOf(session),
    keyed(agents, (k) => keyThere(files, k)),
  );
}

/** The runs of the agents that work for `ticket`. */
export const agentsFor = (agents: WorkAgents, ticket: string): string[] =>
  Object.keys(agents).filter((run) => agents[run]!.ticket === ticket);

/** The agents after a cost note on `ticket` that measured up to `until`. */
export function noted(
  agents: WorkAgents,
  ticket: string,
  until: string,
): WorkAgents {
  const after = { ...agents };
  for (const run of agentsFor(agents, ticket))
    after[run] = { ...agents[run]!, costFrom: until };
  return after;
}

/** The agents once their windows close at `end`, and the run of each whose
 * window did. A window closes when `worked` finds an entry of the agent's in
 * it. */
export function closedAt(
  agents: WorkAgents,
  end: string,
  worked: (run: string, from: string, end: string) => boolean,
): { agents: WorkAgents; closed: string[] } {
  const after = { ...agents };
  const closed = Object.keys(agents).filter(
    (run) =>
      Date.parse(agents[run]!.from) < Date.parse(end) &&
      worked(run, agents[run]!.from, end),
  );
  for (const run of closed) after[run] = { ...agents[run]!, from: end };
  return { agents: after, closed };
}
