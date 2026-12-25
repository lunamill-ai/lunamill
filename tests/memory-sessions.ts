import type { WorkAgents } from "../src/lib/work-agents.mts";
import type { Sessions, Window } from "../src/telemetry/session-send.mts";

/** The machine's sessions, in memory: when each was first seen, and each
 * send's windows. A session not yet seen is first seen at `now`. */
export function memorySessions(now: () => string) {
  const seen = new Map<string, string>();
  const sent: { session: string; repo: string | null; windows: Window[] }[] =
    [];
  const agents = new Map<string, WorkAgents>();
  const sessions: Sessions = {
    agents: {
      read: (session) => agents.get(session) ?? {},
      write: (session, all) => void agents.set(session, all),
    },
    closeAgents: () => [],
    firstSeen: (session) => {
      if (!seen.has(session)) seen.set(session, now());
      return seen.get(session)!;
    },
    locked: async (_session, fn) => fn(),
    quietHere: async () => false,
    send: async (session, repo, windows) => {
      sent.push({ session, repo, windows });
    },
    opener: () => null,
  };
  return { seen, sent, agents, sessions };
}
