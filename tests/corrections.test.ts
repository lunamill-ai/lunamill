// What a person corrected a session about, noted on the ticket, counted for
// the session, and listed in the terminal.
import { describe, expect, it } from "vitest";
import {
  add,
  addFromRun,
  append,
  list,
  MARK,
  moveKept,
  parse,
  parseAdd,
  ticketPlace,
  pullPlace,
  type Asked,
  type Store,
} from "../src/corrections.mts";
import type { Clock } from "../src/lib/clock.mts";
import type { SessionNotes } from "../src/lib/session-corrections.mts";
import { memoryCodeHost } from "./memory-code-host";
import { memoryTickets } from "./memory-tickets";
import { into } from "./printed";

const STOP = [
  "Stop here. Say in one or two sentences what keeps going wrong, then do it",
  "differently in this same message. A promise to do better is not enough.",
  "If something is broken, get it working first.",
];

function memoryStore(start: Partial<SessionNotes> = {}): Store & {
  notes: SessionNotes;
} {
  const s = {
    notes: { kept: [], counts: {}, ...start } as SessionNotes,
    read: () => structuredClone(s.notes),
    write: (n: SessionNotes) => {
      s.notes = structuredClone(n);
    },
  };
  return s;
}

function world(
  o: {
    clock?: Clock | null;
    session?: boolean;
    store?: ReturnType<typeof memoryStore>;
    pull?: { body: string; closes?: string[] } | null;
    failRecord?: Error;
  } = {},
) {
  const memory = memoryTickets(
    [
      { number: 21, title: "Let shoppers save a cart" },
      { number: 22, title: "Add a returns page" },
    ],
    { fail: o.failRecord ? { record: o.failRecord } : {} },
  );
  const host = memoryCodeHost(
    o.pull === null || o.pull === undefined
      ? []
      : [
          {
            number: 70,
            body: o.pull.body,
            closes: o.pull.closes ?? [],
            head: { sha: "a", branch: "work", repository: "acme/widgets" },
          },
        ],
  );
  const store = o.store ?? (o.session === false ? null : memoryStore());
  const out: string[] = [];
  const err: string[] = [];
  const d = () => ({
    tickets: memory.tickets,
    codeHost: host.codeHost,
    own: true,
    clock: o.clock ?? null,
    store,
    branch: () => "work",
    out: into(out),
    err: into(err),
  });
  const note = (
    what: string,
    key: string | null = "21",
    sameAs: number | null = null,
  ) => add({ key, what, sameAs } satisfies Asked, d());
  const comment = async (key = "21") => {
    const entry = (await memory.tickets.read(key)).record.find((e) =>
      e.markers.includes(MARK),
    );
    return entry?.text ?? null;
  };
  const pullComment = async () =>
    (await host.codeHost.comments(70)).find((c) => c.body.includes(MARK))
      ?.body ?? null;
  return { memory, host, store, out, err, d, note, comment, pullComment };
}

const building: Clock = {
  issue: "21",
  start: "2026-12-24T00:00:00Z",
  stage: "build",
};

describe("the comment's lines", () => {
  it("reads each numbered line's stage, words, and the note it repeats", () => {
    expect(
      parse(
        "**Corrections on this ticket**\n\n1. While refining: I offered three.\n2. I named it\n   after the code. Same problem as 1.\n",
      ),
    ).toEqual([
      {
        n: 1,
        stage: "While refining",
        words: "I offered three.",
        sameAs: null,
      },
      { n: 2, stage: null, words: "I named it after the code.", sameAs: 1 },
    ]);
  });

  it("counts a number given twice at its first place", () => {
    expect(parse("1. A.\n1. B.\n").map((n) => n.words)).toEqual(["A."]);
  });

  it("adds a note after the last numbered line, keeping a person's words", () => {
    expect(
      append(
        "**Corrections on this ticket**\n\n1. A.\n\nA person's line.",
        "x",
        { n: 2, stage: null, words: "B", sameAs: null },
      ),
    ).toBe(
      "**Corrections on this ticket**\n\n1. A.\n2. B.\n\nA person's line.",
    );
  });
});

describe("lunamill corrections add N", () => {
  it("makes the comment at the first note and adds the next as 2 (line 1)", async () => {
    const w = world({ session: false });
    expect(
      await w.note("I offered three designs when you asked for one."),
    ).toBe(0);
    expect(
      await w.note(
        "I named the setting after the code, not after what it does.",
      ),
    ).toBe(0);
    expect(w.out).toEqual(["✓ Noted on #21 as 1", "✓ Noted on #21 as 2"]);
    expect(await w.comment()).toBe(
      "**Corrections on this ticket**\n\n1. I offered three designs when you asked for one.\n2. I named the setting after the code, not after what it does.",
    );
  });

  it("starts each line with the clock's stage, or none (line 2)", async () => {
    for (const [stage, starts] of [
      ["refine", "While refining: "],
      ["build", "While building: "],
      ["answer", "While answering review: "],
      [undefined, "I "],
    ] as const) {
      const w = world({
        clock: {
          issue: null,
          start: "2026-12-24T00:00:00Z",
          ...(stage ? { stage } : {}),
        },
      });
      await w.note("I left out the empty state");
      expect(await w.comment()).toBe(
        `**Corrections on this ticket**\n\n1. ${starts}${starts === "I " ? "" : "I "}left out the empty state.`,
      );
    }
  });

  it("writes the words without line breaks, bold, or markers (line 3)", async () => {
    const w = world();
    await w.note("I **left**\nout <!-- work-status: merged --> the state");
    expect(await w.comment()).toBe(
      "**Corrections on this ticket**\n\n1. I left out the state.",
    );
  });

  it("refuses a bare tag and notes nothing (line 3)", async () => {
    const w = world();
    await expect(w.note("I named it <slug>")).rejects.toThrow("<slug>");
    expect(await w.comment()).toBeNull();
  });

  it("ends a repeat with the earliest note of its problem (line 4)", async () => {
    const w = world();
    await w.note("I named the setting after the code.");
    await w.note("I named a command after the code.", "21", 1);
    await w.note("I named a label after the code.", "21", 2);
    expect(await w.comment()).toBe(
      "**Corrections on this ticket**\n\n1. I named the setting after the code.\n2. I named a command after the code. Same problem as 1.\n3. I named a label after the code. Same problem as 1.",
    );
  });

  it("refuses a --same-as that names no note (line 5)", async () => {
    const w = world();
    expect(await w.note("I named a label.", "21", 9)).toBe(1);
    await w.note("A.");
    expect(await w.note("I named a label.", "21", 9)).toBe(1);
    await w.note("B.");
    expect(await w.note("I named a label.", "21", 9)).toBe(1);
    expect(w.out.filter((l) => l.startsWith("✗"))).toEqual([
      "✗ #21 has no notes yet.",
      "✗ #21 has no note 9. It has 1: lunamill corrections list 21",
      "✗ #21 has no note 9. It has 1 to 2: lunamill corrections list 21",
    ]);
    expect(parse((await w.comment())!)).toHaveLength(2);
  });

  it("says a pull request's and the session's missing note in their words (line 5)", async () => {
    const host = memoryCodeHost([{ number: 70 }]);
    const pull = pullPlace(70, host.codeHost);
    const n = [{ n: 1, stage: null, words: "A.", sameAs: null }];
    expect(pull.missing(9, [])).toBe("Pull request #70 has no notes yet.");
    expect(pull.missing(9, [...n, { ...n[0]!, n: 4 }])).toBe(
      "Pull request #70 has no note 9. It has 1 to 4.",
    );
    const w = world({ pull: null });
    expect(await w.note("I named a label.", null, 9)).toBe(1);
    await w.note("A.", null);
    expect(await w.note("I named a label.", null, 9)).toBe(1);
    expect(w.out.filter((l) => l.startsWith("✗"))).toEqual([
      "✗ This session has no notes yet.",
      "✗ This session has no note 9. It has 1: lunamill corrections list",
    ]);
  });

  it("counts this session's notes about a problem, and stops at the third alone (lines 6 and 7)", async () => {
    const w = world();
    await w.note("I named the setting after the code.");
    await w.note("I offered three designs.");
    await w.note("I named a command after the code.", "21", 1);
    await w.note("I named a label after the code.", "21", 3);
    await w.note("I named a flag after the code.", "21", 1);
    await w.note("I offered two designs.", "21", 2);
    expect(w.out).toEqual([
      "✓ Noted on #21 as 1",
      "✓ Noted on #21 as 2",
      "✓ Noted on #21 as 3, the second about this problem in this session",
      "✓ Noted on #21 as 4, the third about this problem in this session",
      ...STOP,
      "✓ Noted on #21 as 5, the fourth about this problem in this session",
      "✓ Noted on #21 as 6, the second about this problem in this session",
    ]);
  });

  it("counts no note another session wrote (line 6)", async () => {
    const w = world();
    const other = world({ store: memoryStore() });
    await add(
      { key: "21", what: "A.", sameAs: null },
      { ...other.d(), tickets: w.memory.tickets },
    );
    await w.note("B.", "21", 1);
    await w.note("C.", "21", 1);
    expect(w.out).toEqual([
      "✓ Noted on #21 as 2",
      "✓ Noted on #21 as 3, the second about this problem in this session",
    ]);
  });

  it("changes nothing for words already noted (line 8)", async () => {
    const w = world();
    await w.note("I named it after the code.");
    await w.note("I named it after the code.", "21", 1);
    await w.note("i named it after the code");
    expect(w.out.slice(1)).toEqual([
      "- Already noted on #21, as 1.",
      "- Already noted on #21, as 1.",
    ]);
    expect(Object.values(w.store!.notes.counts)).toEqual([1]);
  });

  it("says no words or no ticket (line 9)", async () => {
    expect(parseAdd(["21", ""])).toEqual({
      code: 2,
      line: 'Say what was wrong: lunamill corrections add 21 "WHAT"',
    });
    expect(parseAdd(["21"])).toMatchObject({ code: 2 });
    expect(parseAdd([])).toEqual({
      code: 2,
      line: 'Say what was wrong: lunamill corrections add N "WHAT"',
    });
    expect(parseAdd(["21", "--same-as", "2", "I x."])).toEqual({
      key: "21",
      sameAs: 2,
      what: "I x.",
    });
    expect(parseAdd(["I x."])).toEqual({
      key: null,
      sameAs: null,
      what: "I x.",
    });
    const w = world();
    expect(await w.note("I left out the empty state.", "999")).toBe(1);
    expect(w.out).toEqual(["✗ #999 was not found."]);
  });

  it("writes a note with N outside a session, and counts nothing (line 16)", async () => {
    const w = world({ session: false });
    await w.note("A.");
    await w.note("B.", "21", 1);
    await w.note("C.", "21", 1);
    expect(w.out).toEqual([
      "✓ Noted on #21 as 1",
      "✓ Noted on #21 as 2",
      "✓ Noted on #21 as 3",
    ]);
  });

  it("keeps a person's edit, and starts again at 1 when they delete the comment (line 15)", async () => {
    const w = world();
    await w.note("A.");
    await w.note("B.", "21", 1);
    const entry = (await w.memory.tickets.read("21")).record.find((e) =>
      e.markers.includes(MARK),
    )!;
    await w.memory.tickets.record.update(entry.id, {
      text: "**Corrections on this ticket**\n\n1. A, as I see it.\n7. B.\n\nThanks.",
      markers: [MARK],
      tellsPerson: true,
    });
    await w.note("C.", "21", 1);
    expect(await w.comment()).toBe(
      "**Corrections on this ticket**\n\n1. A, as I see it.\n7. B.\n8. C. Same problem as 1.\n\nThanks.",
    );
    expect(w.out.at(-4)).toBe(
      "✓ Noted on #21 as 8, the third about this problem in this session",
    );
    await w.memory.tickets.record.remove(entry.id);
    w.out.length = 0;
    await w.note("D.");
    await w.note("E.", "21", 1);
    expect(w.out).toEqual([
      "✓ Noted on #21 as 1",
      "✓ Noted on #21 as 2, the second about this problem in this session",
    ]);
  });
});

describe("a note with no N", () => {
  it("goes on the ticket the session works on (line 10)", async () => {
    const w = world({ clock: building });
    await w.note("A.", null);
    expect(w.out).toEqual(["✓ Noted on #21 as 1"]);
    expect(await w.comment()).toContain("1. While building: A.");
  });

  it("goes on the ticket the branch's pull request closes, then one it builds part of (line 10)", async () => {
    const closes = world({ pull: { body: "Closes #22", closes: ["22"] } });
    await closes.note("A.", null);
    expect(closes.out).toEqual(["✓ Noted on #22 as 1"]);
    const part = world({ pull: { body: "Part of #22" } });
    await part.note("A.", null);
    expect(part.out).toEqual(["✓ Noted on #22 as 1"]);
  });

  it("goes on the pull request when it builds no ticket (line 10)", async () => {
    const w = world({ pull: { body: "No link" } });
    await w.note("A.", null);
    expect(w.out).toEqual(["✓ Noted on pull request #70 as 1"]);
    expect(await w.pullComment()).toBe(
      `**Corrections on this pull request**\n\n1. A.\n\n${MARK}\n<!-- agent -->`,
    );
    await w.note("A.", null);
    expect(w.out.at(-1)).toBe("- Already noted on pull request #70, as 1.");
  });

  it("is kept for the session with nowhere to go, and counts as any other (line 11)", async () => {
    const w = world();
    await w.note("I explained the choice in words from the code.", null);
    await w.note("I named it from the code.", null, 1);
    await w.note("I named it from the code.", null);
    expect(w.out).toEqual([
      "✓ Noted for this session as 1. It goes on its next ticket or pull request",
      "✓ Noted for this session as 2, the second about this problem in this session. It goes on its next ticket or pull request",
      "- Already noted for this session, as 2.",
    ]);
  });

  it("is refused while the session refines several (line 12)", async () => {
    const w = world({
      clock: {
        issue: null,
        start: "2026-12-24T00:00:00Z",
        batch: ["21", "22"],
      },
    });
    expect(await w.note("A.", null)).toBe(1);
    expect(w.out).toEqual([
      '✗ This session refines several tickets. Name one: lunamill corrections add N "WHAT"',
    ]);
  });

  it("is refused outside a session with no pull request (line 16)", async () => {
    const w = world({ session: false });
    expect(await w.note("A.", null)).toBe(1);
    expect(w.out).toEqual([
      '✗ Name a ticket: lunamill corrections add N "WHAT"',
    ]);
  });
});

describe("the kept notes' move", () => {
  const kept = () =>
    memoryStore({
      kept: [
        { text: "I offered three designs.", stage: "refine", sameAs: null },
        { text: "I offered two designs.", stage: null, sameAs: 1 },
        { text: "I offered four designs.", stage: null, sameAs: 2 },
      ],
      counts: { "kept:1": 3 },
    });

  it("moves them in order, with their repeats and counts, and says so on standard error (line 13)", async () => {
    const store = kept();
    const w = world({ store });
    await add(
      { key: "21", what: "A.", sameAs: null },
      { ...w.d(), store: null },
    );
    w.out.length = 0;
    await w.note("I offered five designs.", "21", 2);
    expect(w.err).toEqual(["✓ Moved 3 notes to #21, as 2, 3, and 4"]);
    expect(w.out).toEqual([
      "✓ Noted on #21 as 5, the fourth about this problem in this session",
    ]);
    expect(await w.comment()).toBe(
      "**Corrections on this ticket**\n\n1. A.\n2. While refining: I offered three designs.\n3. I offered two designs. Same problem as 2.\n4. I offered four designs. Same problem as 2.\n5. I offered five designs. Same problem as 2.",
    );
    expect(store.notes.kept).toEqual([]);
  });

  it("drops one already there, and repeats the one there (line 13)", async () => {
    const store = kept();
    const w = world({ store });
    await add(
      { key: "21", what: "I offered three designs.", sameAs: null },
      { ...w.d(), store: null },
    );
    await moveKept(ticketPlace("21", w.memory.tickets), store, into(w.err));
    expect(w.err).toEqual(["✓ Moved 2 notes to #21, as 2 and 3"]);
    expect(await w.comment()).toContain(
      "2. I offered two designs. Same problem as 1.\n3. I offered four designs. Same problem as 1.",
    );
  });

  it("prints nothing when every one is dropped, or one note in the singular (line 13)", async () => {
    const one = memoryStore({
      kept: [{ text: "A.", stage: null, sameAs: null }],
    });
    const w = world({ store: one });
    await moveKept(ticketPlace("21", w.memory.tickets), one, into(w.err));
    expect(w.err).toEqual(["✓ Moved 1 note to #21, as 1"]);
    one.notes.kept = [{ text: "a", stage: null, sameAs: null }];
    await moveKept(ticketPlace("21", w.memory.tickets), one, into(w.err));
    expect(w.err).toHaveLength(1);
    expect(one.notes.kept).toEqual([]);
  });

  it("keeps them when the write fails, and the add still adds its own (line 14)", async () => {
    const store = kept();
    const w = world({ store });
    const failing = {
      ...ticketPlace("21", w.memory.tickets),
      write: async () => {
        throw new Error("GitHub is down.");
      },
    };
    await moveKept(failing, store, into(w.err));
    expect(w.err).toEqual([
      "? 3 notes stay on this machine: couldn't add them to #21 (GitHub is down)",
    ]);
    expect(store.notes.kept).toHaveLength(3);
    store.notes.kept = store.notes.kept.slice(0, 1);
    await moveKept(failing, store, into(w.err));
    expect(w.err.at(-1)).toBe(
      "? 1 note stays on this machine: couldn't add it to #21 (GitHub is down)",
    );
  });
});

describe("lunamill corrections list", () => {
  it("prints the ticket's notes in columns, or none noted (line 17)", async () => {
    const w = world({ clock: { ...building, stage: "refine" } });
    await w.note("I offered three designs when you asked for one.");
    const b = world({ clock: building, store: w.store! });
    const d = { ...b.d(), tickets: w.memory.tickets };
    await add(
      {
        key: "21",
        what: "I named the setting after the code, not after what it does.",
        sameAs: null,
      },
      d,
    );
    await add(
      { key: "21", what: "I named a command after the code.", sameAs: 2 },
      d,
    );
    const out: string[] = [];
    expect(
      await list("21", {
        tickets: w.memory.tickets,
        store: null,
        out: into(out),
      }),
    ).toBe(0);
    expect(out).toEqual([
      "#21  Let shoppers save a cart",
      "",
      "  1  While refining   I offered three designs when you asked for one.",
      "  2  While building   I named the setting after the code, not after what it does.",
      "  3  While building   I named a command after the code. Same problem as 2.",
    ]);
    const none: string[] = [];
    await list("22", {
      tickets: w.memory.tickets,
      store: null,
      out: into(none),
    });
    expect(none).toEqual(["#22  Add a returns page", "", "  none noted"]);
  });

  it("leaves a note's stage blank, its words in line (line 17)", async () => {
    const w = world();
    await w.note("A.");
    const b = world({ clock: building });
    await add(
      { key: "21", what: "B.", sameAs: null },
      { ...b.d(), tickets: w.memory.tickets },
    );
    const out: string[] = [];
    await list("21", {
      tickets: w.memory.tickets,
      store: null,
      out: into(out),
    });
    expect(out.slice(2)).toEqual([
      "  1                   A.",
      "  2  While building   B.",
    ]);
  });

  it("prints the session's kept notes without N, and refuses outside a session (line 17)", async () => {
    const store = memoryStore({
      kept: [{ text: "A.", stage: null, sameAs: null }],
    });
    const w = world();
    const out: string[] = [];
    await list(null, { tickets: w.memory.tickets, store, out: into(out) });
    expect(out).toEqual(["This session", "", "  1  A."]);
    const none: string[] = [];
    await list(null, {
      tickets: w.memory.tickets,
      store: memoryStore(),
      out: into(none),
    });
    expect(none).toEqual(["This session", "", "  none noted"]);
    const outside: string[] = [];
    expect(
      await list(null, {
        tickets: w.memory.tickets,
        store: null,
        out: into(outside),
      }),
    ).toBe(1);
    expect(outside).toEqual(["✗ Name a ticket: lunamill corrections list N"]);
  });
});

describe("Publish's note", () => {
  it("goes on the run's ticket with its stage, or its pull request, and drops a --same-as that names nothing (lines 18 and 19)", async () => {
    const w = world({ pull: { body: "" } });
    const log: string[] = [];
    const d = {
      tickets: w.memory.tickets,
      codeHost: w.host.codeHost,
      log: (l: string) => log.push(l),
    };
    await addFromRun(
      { ticket: "21" },
      { sameAs: null, what: "I left out the empty state.", stage: "build" },
      d,
    );
    await addFromRun(
      { ticket: "21" },
      { sameAs: 9, what: "I left out the error.", stage: "answer" },
      d,
    );
    await addFromRun(
      { pull: 70 },
      { sameAs: null, what: "A.", stage: "answer" },
      d,
    );
    expect(await w.comment()).toBe(
      "**Corrections on this ticket**\n\n1. While building: I left out the empty state.\n2. While answering review: I left out the error.",
    );
    expect(await w.pullComment()).toContain("1. While answering review: A.");
    expect(log).toEqual([
      "Noted on #21 as 1.",
      "Noted without --same-as 9: #21 has no note 9. It has 1: lunamill corrections list 21",
      "Noted on #21 as 2.",
      "Noted on pull request #70 as 1.",
    ]);
  });
});
