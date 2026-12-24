// The corrections a session keeps on this machine: the notes it made before
// there was a ticket or a pull request to put them on, and how many notes
// about each problem it has written. It lives beside the session's cost
// clock, keyed by CLAUDE_CODE_SESSION_ID. Node built-ins only, as the clock
// is.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sessionFiles } from "./clock.mts";

/** A note kept for this session. `sameAs` is the number of the kept note it
 * repeats, counted from 1. */
export type Kept = {
  text: string;
  stage: string | null;
  sameAs: number | null;
};

/** `counts` is keyed `ENTRY:N`: ENTRY the ID of the ticket's record entry
 * or of the pull request's comment, or `kept`, and N the first note of the
 * problem. */
export type SessionNotes = { kept: Kept[]; counts: Record<string, number> };

export const KEPT = "kept";

export const notesPath = (session: string, dir = sessionFiles().dir) =>
  join(dir, `session-corrections-${session}`);

const empty = (): SessionNotes => ({ kept: [], counts: {} });

const isKept = (k: unknown): k is Kept => {
  if (typeof k !== "object" || k === null) return false;
  const { text, stage, sameAs } = k as Record<string, unknown>;
  return (
    typeof text === "string" &&
    (stage === null || typeof stage === "string") &&
    (sameAs === null || Number.isInteger(sameAs))
  );
};

/** The file's text as the session's notes; none when it is not one. */
export function parseNotes(text: string): SessionNotes {
  try {
    const read = JSON.parse(text) as { kept?: unknown; counts?: unknown };
    const kept = Array.isArray(read.kept) ? read.kept.filter(isKept) : [];
    const counts: Record<string, number> = {};
    if (typeof read.counts === "object" && read.counts !== null)
      for (const [key, n] of Object.entries(read.counts))
        if (Number.isInteger(n)) counts[key] = n as number;
    return { kept, counts };
  } catch {
    return empty();
  }
}

/** What the file at `path` holds; none when there is none or it can't be
 * read. */
export function readNotes(path: string): SessionNotes {
  try {
    return existsSync(path) ? parseNotes(readFileSync(path, "utf8")) : empty();
  } catch {
    return empty();
  }
}

export function writeNotes(path: string, notes: SessionNotes): void {
  writeFileSync(path, JSON.stringify(notes));
}
