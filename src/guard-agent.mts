// The PreToolUse hook on the tool that starts an agent, run as `lunamill
// guard agent`. While a session refines several tickets at once, it ties
// each agent whose prompt starts with `lunamill-ticket: KEY` to that ticket,
// before the agent starts, so its spend is counted on the ticket. It refuses
// a reader or a readiness check that names none of them.
import { readFileSync } from "node:fs";
import { loadSettings, targetOf } from "./config.mts";
import { readClock, type Clock } from "./lib/clock.mts";
import * as say from "./lib/output.mts";
import {
  newAgent,
  READER,
  readAgents,
  writeAgents,
  type WorkAgents,
} from "./lib/work-agents.mts";
import { withLock } from "./telemetry/sessions.mts";
import { openTickets } from "./tickets/index.mts";

export type AgentInput = {
  session_id?: string;
  tool_use_id?: string;
  tool_input?: { subagent_type?: string; prompt?: string };
};

export type Deps = {
  clock: (session: string) => Clock | null;
  agents: {
    read: (session: string) => WorkAgents;
    write: (session: string, agents: WorkAgents) => void;
  };
  /** Runs `fn` holding the session's lock, and says whether it did. */
  locked: (session: string, fn: () => void) => Promise<boolean>;
  /** A ticket's key as the ticket system reads what was typed, and how it
   * writes it. */
  read: (typed: string) => Promise<{ key: string; ref: string }>;
  now: () => Date;
};

const READINESS = "lunamill-ticket-readiness";

const BLOCKED = "Blocked by lunamill guard agent:";

const unnamed = (type: string) =>
  `${BLOCKED} a ${type}'s prompt starts with the line "lunamill-ticket: KEY", for a ticket this session is refining with others.`;

const UNRECORDED = `${BLOCKED} couldn't record which ticket this agent works for. Start it again.`;

/** The key on the prompt's first line, or null when it is not the line that
 * ties an agent to a ticket. */
export const tieOf = (prompt: string): string | null =>
  /^lunamill-ticket: (\S+)[ \t]*\r?(?:\n|$)/.exec(prompt)?.[1] ?? null;

/** The refusal for this agent, or null to let it start, recorded when it
 * works for a ticket of the batch. */
export async function checkAgent(
  input: AgentInput,
  d: Deps,
): Promise<string | null> {
  const session = input.session_id ?? "";
  const type = input.tool_input?.subagent_type ?? "";
  const batch = (session && d.clock(session)?.batch) || null;
  if (!batch) return type === READER ? unnamed(READER) : null;
  const typed = tieOf(input.tool_input?.prompt ?? "");
  const named =
    typed === null
      ? null
      : batch.includes(typed)
        ? { key: typed, ref: typed }
        : await d.read(typed).catch(() => ({ key: typed, ref: typed }));
  if (named === null || !batch.includes(named.key)) {
    if (type === READER || type === READINESS) return unnamed(type);
    return (
      named &&
      `${BLOCKED} ${named.ref} is not a ticket this session is refining with others.`
    );
  }
  const run = input.tool_use_id;
  const recorded =
    !!run &&
    (await d.locked(session, () =>
      d.agents.write(session, {
        ...d.agents.read(session),
        [run]: newAgent(named.key, type, d.now().toISOString()),
      }),
    ));
  return recorded ? null : UNRECORDED;
}

/** `lunamill guard agent`. */
export async function run(): Promise<number> {
  let input: AgentInput = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8") || "{}") as AgentInput;
  } catch {
    // No input: nothing to check.
  }
  const refusal = await checkAgent(input, {
    clock: readClock,
    agents: { read: readAgents, write: writeAgents },
    locked: async (session, fn) =>
      (await withLock(
        process.env,
        session,
        () => {
          fn();
          return true;
        },
        { waitMs: 5000 },
      )) === true,
    read: async (typed) => {
      const settings = await loadSettings();
      const { tickets } = await openTickets(
        settings,
        targetOf(settings, process.env),
      );
      const key = tickets.key(typed);
      return { key, ref: tickets.ref(key) };
    },
    now: () => new Date(),
  }).catch(() =>
    // A reader never starts with nothing to say which ticket it is on.
    input.tool_input?.subagent_type === READER ? UNRECORDED : null,
  );
  if (refusal === null) return 0;
  say.plainError(refusal);
  return 2;
}
