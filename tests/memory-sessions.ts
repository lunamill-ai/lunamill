import type { Sessions, Window } from "../src/telemetry/session-send.mts";

/** The machine's sessions, in memory: when each was first seen, and each
 * send's windows. A session not yet seen is first seen at `now`. */
export function memorySessions(now: () => string) {
  const seen = new Map<string, string>();
  const sent: { session: string; repo: string | null; windows: Window[] }[] =
    [];
  const sessions: Sessions = {
    firstSeen: (session) => {
      if (!seen.has(session)) seen.set(session, now());
      return seen.get(session)!;
    },
    locked: async (_session, fn) => fn(),
    send: async (session, repo, windows) => {
      sent.push({ session, repo, windows });
    },
    opener: () => null,
  };
  return { seen, sent, sessions };
}
