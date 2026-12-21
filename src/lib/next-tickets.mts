// Which tickets to refine next: Backlog's, in the board's order, without
// those that wait on another. `lunamill ticket next` prints them.
import { compareKeys, type Board, type Key } from "../tickets/types.mts";
import { listed } from "./listed.mts";
import {
  cardOf,
  derive,
  type Columns,
  type Issue,
  type RepoSnapshot,
} from "./work-status.mts";

/** The order of the board's cards, top first, then by key. A ticket with
 * no place on the board comes after those with one. */
export const byBoard =
  (board: Board) =>
  (a: Key, b: Key): number => {
    const rank = (k: Key) => board.items.get(k)?.rank ?? Infinity;
    return rank(a) - rank(b) || compareKeys(a, b);
  };

export type Next = {
  picked: Issue[];
  /** Each ticket read before the last one picked that waits on another,
   * and the open tickets it waits on. */
  passed: { key: Key; waitsOn: Key[] }[];
};

/** The first `count` tickets in Backlog, as `lunamill status` reads it, that
 * have no open blocker. */
export async function nextTickets(
  snapshot: RepoSnapshot,
  board: Board,
  count: number,
  o: { columns: Columns; openBlockers: (key: Key) => Promise<Key[]> },
): Promise<Next> {
  const order = byBoard(board);
  const backlog = snapshot.issues
    .filter(
      (issue) =>
        derive(
          issue,
          cardOf(board, issue.key, o.columns),
          snapshot.pulls,
          o.columns,
          snapshot.across?.get(issue.key),
        ).status === "Backlog",
    )
    .sort((a, b) => order(a.key, b.key));
  const next: Next = { picked: [], passed: [] };
  for (const issue of backlog) {
    if (next.picked.length === count) break;
    const waitsOn = await o.openBlockers(issue.key);
    if (waitsOn.length > 0) next.passed.push({ key: issue.key, waitsOn });
    else next.picked.push(issue);
  }
  return next;
}

/** What `lunamill ticket next` prints, and its exit code. */
export function nextLines(
  { picked, passed }: Next,
  count: number,
  ref: (key: Key) => string,
): { lines: string[]; code: number } {
  const lines = [
    ...picked.map((t) => `${ref(t.key)}  ${t.title}`),
    ...passed.map(
      (p) =>
        `Passed over: ${ref(p.key)} waits on ${listed(p.waitsOn.map(ref))}`,
    ),
  ];
  if (picked.length === 0)
    return {
      lines: [...lines, "No ticket in Backlog waits on nothing"],
      code: 1,
    };
  if (picked.length < count)
    lines.push(
      `${picked.length} of ${count}: no other ticket in Backlog waits on nothing`,
    );
  return { lines, code: 0 };
}
