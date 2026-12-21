// Which tickets `lunamill ticket next` picks, with no ticket system.
import { describe, expect, it } from "vitest";
import { nextLines, nextTickets } from "../src/lib/next-tickets.mts";
import { DEFAULT_COLUMNS, type Issue } from "../src/lib/work-status.mts";
import type { Board, Key } from "../src/tickets/types.mts";

const issue = (key: Key, over: Partial<Issue> = {}): Issue =>
  ({
    key,
    title: `Ticket ${key}`,
    body: "",
    labels: [],
    finishedAt: null,
    comments: [],
    record: [],
    ...over,
  }) as Issue;

/** A board whose cards sit in `status`, in the order given, top first. */
const board = (cards: [Key, string, number?][]): Board => ({
  projectId: "",
  columnField: "",
  fields: [],
  items: new Map(
    cards.map(([key, status, rank], i) => [
      key,
      {
        itemId: key,
        status,
        updatedAt: "2026-12-01T00:00:00Z",
        rank: rank ?? i,
      } as never,
    ]),
  ),
});

/** What the command prints for `count` tickets, and its exit code. */
async function next(
  keys: Key[],
  count: number,
  cards: Board,
  waits: Record<Key, Key[]> = {},
) {
  const asked: Key[] = [];
  const found = await nextTickets(
    { issues: keys.map((k) => issue(k)), pulls: [] },
    cards,
    count,
    {
      columns: DEFAULT_COLUMNS,
      openBlockers: async (k) => (asked.push(k), waits[k] ?? []),
    },
  );
  return { ...nextLines(found, count, (k) => `#${k}`), asked };
}

describe("the tickets lunamill ticket next picks", () => {
  it("are the first COUNT of Backlog in the board's order, and none in another column", async () => {
    const r = await next(
      ["51", "52", "53", "54"],
      2,
      board([
        ["54", "Backlog"],
        ["51", "Ready"],
        ["53", "Backlog"],
        ["52", "Backlog"],
      ]),
    );

    expect(r.lines).toEqual(["#54  Ticket 54", "#53  Ticket 53"]);
    expect(r.code).toBe(0);
  });

  it.each([
    ["no board", board([])],
    [
      "one shared place",
      board([
        ["10", "Backlog", 0],
        ["9", "Backlog", 0],
      ]),
    ],
  ])("go by key, lowest first, with %s", async (_what, cards) => {
    expect((await next(["10", "9"], 2, cards)).lines).toEqual([
      "#9  Ticket 9",
      "#10  Ticket 10",
    ]);
  });

  it("put one with no place on the board after those with one", async () => {
    const r = await next(["51", "52"], 2, board([["52", "Backlog"]]));

    expect(r.lines).toEqual(["#52  Ticket 52", "#51  Ticket 51"]);
  });

  it("leave out a ticket that waits, naming each open ticket it waits on", async () => {
    const r = await next(["1", "2", "3", "4"], 2, board([]), {
      "1": ["3"],
      "2": ["3", "7"],
    });

    expect(r.lines).toEqual([
      "#3  Ticket 3",
      "#4  Ticket 4",
      "Passed over: #1 waits on #3",
      "Passed over: #2 waits on #3 and #7",
    ]);
  });

  it("stop at COUNT, reading and naming no blocked ticket after it", async () => {
    const r = await next(["1", "2"], 1, board([]), { "2": ["1"] });

    expect(r.lines).toEqual(["#1  Ticket 1"]);
    expect(r.asked).toEqual(["1"]);
  });

  it("say how many there are when fewer than COUNT qualify", async () => {
    const r = await next(["1", "2", "3"], 5, board([]), { "3": ["1"] });

    expect(r.lines).toEqual([
      "#1  Ticket 1",
      "#2  Ticket 2",
      "Passed over: #3 waits on #1",
      "2 of 5: no other ticket in Backlog waits on nothing",
    ]);
    expect(r.code).toBe(0);
  });

  it("are none, with exit 1, when every one waits", async () => {
    const r = await next(["3"], 5, board([]), { "3": ["1"] });

    expect(r.lines).toEqual([
      "Passed over: #3 waits on #1",
      "No ticket in Backlog waits on nothing",
    ]);
    expect(r.code).toBe(1);
  });
});
