// What a person corrected a session about, noted where they can read it:
//
//   lunamill corrections add [N] [--same-as K] "WHAT"
//   lunamill corrections list [N]
//
// The first adds a numbered line to N's one corrections comment, or, with no
// N, to the ticket the session works on, the one its branch's pull request
// builds, that pull request, or, with none of them, to the notes the session
// keeps on this machine until there is one. It counts the notes this session
// wrote about each problem, and at the third about one tells the session to
// stop and change its approach. The second prints them.
//
// The visible lines are the record; the marker only finds the comment.
import { execFileSync } from "node:child_process";
import type { CodeHost } from "./code-host/types.mts";
import { refuseBareTags } from "./guard-ticket-text.mts";
import { withoutMarkers } from "./handoff/requests.mts";
import type { Clock } from "./lib/clock.mts";
import * as say from "./lib/output.mts";
import { ticketsOf } from "./lib/pull-tickets.mts";
import {
  KEPT,
  type Kept,
  type SessionNotes,
} from "./lib/session-corrections.mts";
import { AGENT_MARK } from "./tickets/record-comments.mts";
import { NotFoundError, type Key, type Tickets } from "./tickets/types.mts";

export const MARK = "<!-- corrections: v1 -->";
export const TICKET_HEAD = "**Corrections on this ticket**";
export const PULL_HEAD = "**Corrections on this pull request**";

/** The most a note's words hold, as Publish cuts a word. */
const MOST = 1000;

const STAGES: Record<string, string> = {
  refine: "While refining",
  build: "While building",
  answer: "While answering review",
};

export const STOP = [
  "Stop here. Say in one or two sentences what keeps going wrong, then do it",
  "differently in this same message. A promise to do better is not enough.",
  "If something is broken, get it working first.",
];

/** One numbered line. `stage` is as it is shown, such as "While building". */
export type Note = {
  n: number;
  stage: string | null;
  words: string;
  sameAs: number | null;
};

const NUMBERED = /^\s*(\d+)\.\s+(.*)$/;
const isNumbered = (line: string) => NUMBERED.test(line.trimEnd());
const STAGED = /^(While [^:]{1,40}): (.*)$/;
const SAME = /\s*Same problem as (\d+)\.$/;

/** The comment's text as its lines, each with the line break it ends in. */
const linesOf = (text: string) => text.split(/(?<=\n)/);

/** The numbered lines of a comment, each at its first place. A person may
 * have wrapped one. */
export function parse(text: string): Note[] {
  const lines = linesOf(text);
  const notes: Note[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = NUMBERED.exec(lines[i]!.trimEnd());
    if (!m) continue;
    let whole = m[2]!;
    while (
      i + 1 < lines.length &&
      lines[i + 1]!.trim() !== "" &&
      !isNumbered(lines[i + 1]!)
    )
      whole += ` ${lines[++i]!.trim()}`;
    const n = Number(m[1]);
    if (notes.some((note) => note.n === n)) continue;
    const staged = STAGED.exec(whole);
    let words = staged ? staged[2]! : whole;
    const same = SAME.exec(words);
    if (same) words = words.slice(0, same.index);
    notes.push({
      n,
      stage: staged ? staged[1]! : null,
      words: words.trim(),
      sameAs: same ? Number(same[1]) : null,
    });
  }
  return notes;
}

/** The words as one line, with nothing that would pass for one of
 * Lunamill's markers or end the bold of a heading. */
export const clean = (what: string): string =>
  withoutMarkers(what.replaceAll("**", ""))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MOST)
    .trim();

/** The words as a line ends them. */
const ended = (words: string) => (/[.?!]$/.test(words) ? words : `${words}.`);

const comparable = (words: string) =>
  words.trim().toLowerCase().replace(/\.$/, "");

export const sameWords = (a: string, b: string) =>
  comparable(a) === comparable(b);

/** The first note of the problem `k` is about. */
export function rootOf(notes: Note[], k: number): number {
  const seen = new Set<number>();
  let at = k;
  for (;;) {
    const next = notes.find((note) => note.n === at)?.sameAs ?? null;
    if (next === null || seen.has(next) || !notes.some((n) => n.n === next))
      return at;
    seen.add(at);
    at = next;
  }
}

export const stageOf = (stage: string | null | undefined): string | null =>
  (stage && STAGES[stage]) ?? null;

/** A note's line, without its number. */
export const lineOf = (note: Omit<Note, "n">): string =>
  `${note.stage ? `${note.stage}: ` : ""}${ended(note.words)}${
    note.sameAs === null ? "" : ` Same problem as ${note.sameAs}.`
  }`;

/** The comment's text with the note after its last numbered line, or a new
 * comment's under `head`. */
export function append(text: string | null, head: string, note: Note): string {
  const line = `${note.n}. ${lineOf(note)}`;
  if (text === null || text.trim() === "") return `${head}\n\n${line}`;
  const lines = linesOf(text);
  let last = -1;
  lines.forEach((l, i) => {
    if (isNumbered(l)) {
      last = i;
      while (
        last + 1 < lines.length &&
        lines[last + 1]!.trim() !== "" &&
        !isNumbered(lines[last + 1]!)
      )
        last++;
    }
  });
  if (last === -1) return `${text.trimEnd()}\n\n${line}`;
  const before = lines.slice(0, last + 1).join("");
  const after = lines.slice(last + 1).join("");
  return `${before.endsWith("\n") ? before : `${before}\n`}${line}${after ? `\n${after}` : ""}`;
}

const nextNumber = (notes: Note[]) =>
  Math.max(0, ...notes.map((note) => note.n)) + 1;

const ORDINALS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];
const ordinal = (n: number) => ORDINALS[n - 1] ?? `${n}th`;

// ------------------------------------------------------------ Places

/** Where notes are kept: a ticket's comment, a pull request's, or this
 * session's file. */
export type Place = {
  /** As a line says where a note went: "on #21". */
  where: string;
  /** As a line says where notes moved: "#21". */
  to: string;
  /** What the line saying K is no note there says. */
  missing(k: number, notes: Note[]): string;
  /** The comment's ID, or null with none, and its notes. */
  read(): Promise<{ id: string | null; notes: Note[]; text: string | null }>;
  /** Writes the comment with `notes` added, and returns its ID. */
  write(id: string | null, text: string | null, notes: Note[]): Promise<string>;
  /** Whether it is the session's own file, so no move goes to it. */
  kept: boolean;
};

const has = (notes: Note[]) => {
  const ns = notes.map((note) => note.n);
  const [lo, hi] = [Math.min(...ns), Math.max(...ns)];
  return lo === hi ? `It has ${lo}` : `It has ${lo} to ${hi}`;
};

/** The comment's visible text, without the marker and the agent mark. */
const visible = (body: string) =>
  body
    .split(/\r?\n/)
    .filter((l) => l.trim() !== MARK && l.trim() !== AGENT_MARK)
    .join("\n")
    .trim();

const withAll = (text: string | null, head: string, notes: Note[]) =>
  notes.reduce<string | null>((t, note) => append(t, head, note), text) ?? "";

type TicketsUsed = Pick<Tickets, "read" | "record" | "ref">;

export function ticketPlace(key: Key, tickets: TicketsUsed): Place {
  const ref = tickets.ref(key);
  const entry = { markers: [MARK], tellsPerson: true };
  return {
    where: `on ${ref}`,
    to: ref,
    kept: false,
    missing: (k, notes) =>
      notes.length === 0
        ? `${ref} has no notes yet.`
        : `${ref} has no note ${k}. ${has(notes)}: lunamill corrections list ${key}`,
    async read() {
      const { record } = await tickets.read(key);
      const found = record.find((e) => e.markers.includes(MARK));
      return found
        ? { id: found.id, text: found.text, notes: parse(found.text) }
        : { id: null, text: null, notes: [] };
    },
    async write(id, text, notes) {
      const body = withAll(text, TICKET_HEAD, notes);
      if (id !== null)
        try {
          await tickets.record.update(id, { text: body, ...entry });
          return id;
        } catch (error) {
          if (!(error instanceof NotFoundError)) throw error;
        }
      return tickets.record.add(key, {
        text: withAll(null, TICKET_HEAD, notes),
        ...entry,
      });
    },
  };
}

type HostUsed = Pick<CodeHost, "comments" | "comment" | "editComment">;

export function pullPlace(pull: number, codeHost: HostUsed): Place {
  const body = (text: string) => `${text}\n\n${MARK}\n${AGENT_MARK}`;
  return {
    where: `on pull request #${pull}`,
    to: `pull request #${pull}`,
    kept: false,
    missing: (k, notes) =>
      notes.length === 0
        ? `Pull request #${pull} has no notes yet.`
        : `Pull request #${pull} has no note ${k}. ${has(notes)}.`,
    async read() {
      const found = (await codeHost.comments(pull)).find(
        (c) =>
          c.path === undefined &&
          c.body.includes(AGENT_MARK) &&
          c.body.split(/\r?\n/).some((l) => l.trim() === MARK),
      );
      if (!found) return { id: null, text: null, notes: [] };
      const text = visible(found.body);
      return { id: String(found.id), text, notes: parse(text) };
    },
    async write(id, text, notes) {
      if (id !== null) {
        await codeHost.editComment(
          Number(id),
          body(withAll(text, PULL_HEAD, notes)),
        );
        return id;
      }
      return String(
        await codeHost.comment(pull, body(withAll(null, PULL_HEAD, notes))),
      );
    },
  };
}

/** The session's file, read and written whole. */
export type Store = { read(): SessionNotes; write(notes: SessionNotes): void };

const asNote = (k: Kept, i: number): Note => ({
  n: i + 1,
  stage: stageOf(k.stage),
  words: k.text,
  sameAs: k.sameAs,
});

/** The notes this session keeps, as a place. */
export function keptPlace(store: Store): Place {
  const stageBack = (shown: string | null) =>
    Object.entries(STAGES).find(([, s]) => s === shown)?.[0] ?? null;
  return {
    where: "for this session",
    to: "this session",
    kept: true,
    missing: (k, notes) =>
      notes.length === 0
        ? "This session has no notes yet."
        : `This session has no note ${k}. ${has(notes)}: lunamill corrections list`,
    async read() {
      return { id: KEPT, text: null, notes: store.read().kept.map(asNote) };
    },
    async write(_id, _text, notes) {
      const now = store.read();
      store.write({
        ...now,
        kept: [
          ...now.kept,
          ...notes.map((note) => ({
            text: note.words,
            stage: stageBack(note.stage),
            sameAs: note.sameAs,
          })),
        ],
      });
      return KEPT;
    },
  };
}

// ------------------------------------------------------------ The move

const message = (e: unknown) =>
  (e instanceof Error ? e.message : String(e)).replace(/\.$/, "");

const listed = (ns: number[]) =>
  ns.length <= 2
    ? ns.join(" and ")
    : `${ns.slice(0, -1).join(", ")}, and ${ns.at(-1)}`;

/** Moves the notes the session keeps to `place`, in order, and prints on
 * `err` what it did. Never throws. */
export async function moveKept(
  place: Place,
  store: Store | null,
  err: say.Out,
): Promise<void> {
  if (!store || place.kept) return;
  let notes: SessionNotes;
  try {
    notes = store.read();
  } catch {
    return;
  }
  const { kept } = notes;
  if (kept.length === 0) return;
  try {
    const { id, text, notes: there } = await place.read();
    const all = [...there];
    const moved = new Map<number, number>();
    const added: Note[] = [];
    kept.forEach((k, i) => {
      const same = all.find((note) => sameWords(note.words, k.text));
      if (same) {
        moved.set(i + 1, same.n);
        return;
      }
      const repeats = k.sameAs === null ? undefined : moved.get(k.sameAs);
      const note: Note = {
        n: nextNumber(all),
        stage: stageOf(k.stage),
        words: k.text,
        sameAs: repeats === undefined ? null : rootOf(all, repeats),
      };
      all.push(note);
      added.push(note);
      moved.set(i + 1, note.n);
    });
    const written = added.length > 0 ? await place.write(id, text, added) : id;
    const counts: Record<string, number> = {};
    for (const [key, count] of Object.entries(notes.counts)) {
      const [entry, first] = [
        key.slice(0, key.lastIndexOf(":")),
        Number(key.slice(key.lastIndexOf(":") + 1)),
      ];
      const to = moved.get(first);
      const at =
        entry === KEPT && to !== undefined && written !== null
          ? `${written}:${rootOf(all, to)}`
          : key;
      if (entry === KEPT && to === undefined) continue;
      counts[at] = (counts[at] ?? 0) + count;
    }
    store.write({ kept: [], counts });
    if (added.length > 0) {
      const many = added.length === 1 ? "1 note" : `${added.length} notes`;
      err(
        say.mark(
          "ok",
          `Moved ${many} to ${place.to}, as ${listed(added.map((note) => note.n))}`,
        ),
      );
    }
  } catch (error) {
    err(
      say.mark(
        "look",
        kept.length === 1
          ? `1 note stays on this machine: couldn't add it to ${place.to} (${message(error)})`
          : `${kept.length} notes stay on this machine: couldn't add them to ${place.to} (${message(error)})`,
      ),
    );
  }
}

// ------------------------------------------------------------ Adding

export type Deps = {
  tickets: TicketsUsed & Pick<Tickets, "key" | "linksIn">;
  codeHost: HostUsed & Pick<CodeHost, "forBranch" | "get" | "closes">;
  /** Whether the code host's own links say which tickets it closes. */
  own: boolean;
  /** The session's clock, or null with none. */
  clock: Clock | null;
  /** The session's file, or null outside a session. */
  store: Store | null;
  branch(): string;
  out: say.Out;
  err: say.Out;
};

/** The ticket a pull request builds: the first it closes, then the first it
 * builds part of. */
async function ticketOfPull(
  pull: number,
  d: Pick<Deps, "codeHost" | "tickets" | "own">,
): Promise<Key | null> {
  const { body } = await d.codeHost.get(pull);
  const links = ticketsOf(
    { body, closes: d.own ? await d.codeHost.closes(pull) : [] },
    d.tickets,
    d.own,
  );
  return links.closes[0] ?? links.partOf[0] ?? null;
}

const SEVERAL =
  'This session refines several tickets. Name one: lunamill corrections add N "WHAT"';
const NAME_ONE = 'Name a ticket: lunamill corrections add N "WHAT"';

/** Where a note with no N goes, or why it can't go anywhere. */
async function placeFor(d: Deps): Promise<Place | { refused: string }> {
  if (d.clock?.batch) return { refused: SEVERAL };
  if (d.clock?.issue) return ticketPlace(d.clock.issue, d.tickets);
  const branch = d.branch();
  const pull = branch === "" ? null : await d.codeHost.forBranch(branch);
  if (pull !== null) {
    const key = await ticketOfPull(pull, d);
    return key === null
      ? pullPlace(pull, d.codeHost)
      : ticketPlace(key, d.tickets);
  }
  return d.store ? keptPlace(d.store) : { refused: NAME_ONE };
}

export type Asked = { key: string | null; sameAs: number | null; what: string };

/** `corrections add`: the exit code. */
export async function add(asked: Asked, d: Deps): Promise<number> {
  const fail = (text: string) => {
    d.out(say.mark("fail", text));
    return 1;
  };
  const what = clean(asked.what);
  refuseBareTags(what);
  let place: Place;
  if (asked.key === null) {
    const found = await placeFor(d);
    if ("refused" in found) return fail(found.refused);
    place = found;
  } else {
    const key = d.tickets.key(asked.key);
    place = ticketPlace(key, d.tickets);
    try {
      await d.tickets.read(key);
    } catch (error) {
      if (error instanceof NotFoundError)
        return fail(`${d.tickets.ref(key)} was not found.`);
      throw error;
    }
  }
  await moveKept(place, d.store, d.err);
  const { id, text, notes } = await place.read();
  const same = notes.find((note) => sameWords(note.words, what));
  if (same) {
    d.out(say.mark("off", `Already noted ${place.where}, as ${same.n}.`));
    return 0;
  }
  if (asked.sameAs !== null && !notes.some((n) => n.n === asked.sameAs))
    return fail(place.missing(asked.sameAs, notes));
  const root = asked.sameAs === null ? null : rootOf(notes, asked.sameAs);
  const note: Note = {
    n: nextNumber(notes),
    stage: stageOf(d.clock?.stage),
    words: what,
    sameAs: root,
  };
  const written = await place.write(id, text, [note]);
  let count = 0;
  if (d.store) {
    const now = d.store.read();
    const key = `${written}:${root ?? note.n}`;
    count = root === null ? 1 : (now.counts[key] ?? 0) + 1;
    d.store.write({ ...now, counts: { ...now.counts, [key]: count } });
  }
  const repeat =
    count >= 2
      ? `, the ${ordinal(count)} about this problem in this session`
      : "";
  const later = place.kept
    ? ". It goes on its next ticket or pull request"
    : "";
  d.out(say.mark("ok", `Noted ${place.where} as ${note.n}${repeat}${later}`));
  if (count === 3) for (const line of STOP) d.out(say.text(line));
  return 0;
}

/** Publish's note, from a run in the cloud: on the run's ticket, or its pull
 * request with none, with the run's stage, counting nothing. What it says
 * goes to `log`. */
export async function addFromRun(
  on: { ticket: Key } | { pull: number },
  asked: { sameAs: number | null; what: string; stage: string },
  d: { tickets: TicketsUsed; codeHost: HostUsed; log: (line: string) => void },
): Promise<void> {
  const place =
    "ticket" in on
      ? ticketPlace(on.ticket, d.tickets)
      : pullPlace(on.pull, d.codeHost);
  const what = clean(asked.what);
  refuseBareTags(what);
  const { id, text, notes } = await place.read();
  const same = notes.find((note) => sameWords(note.words, what));
  if (same) {
    d.log(`Already noted ${place.where}, as ${same.n}.`);
    return;
  }
  let sameAs: number | null = null;
  if (asked.sameAs !== null) {
    if (notes.some((n) => n.n === asked.sameAs))
      sameAs = rootOf(notes, asked.sameAs);
    else
      d.log(
        `Noted without --same-as ${asked.sameAs}: ${place.missing(asked.sameAs, notes)}`,
      );
  }
  const note: Note = {
    n: nextNumber(notes),
    stage: stageOf(asked.stage),
    words: what,
    sameAs,
  };
  await place.write(id, text, [note]);
  d.log(`Noted ${place.where} as ${note.n}.`);
}

// ------------------------------------------------------------ Listing

/** The notes as rows: number, stage, and words, in columns. */
export function rows(notes: Note[]): say.Line[] {
  const n = Math.max(...notes.map((note) => String(note.n).length));
  const stage = Math.max(0, ...notes.map((note) => note.stage?.length ?? 0));
  return notes.map((note) =>
    say.cells([
      { text: "  " },
      say.name(String(note.n).padStart(n)),
      { text: "  " },
      ...(stage > 0
        ? [say.skip((note.stage ?? "").padEnd(stage)), { text: "   " }]
        : []),
      say.asIs(
        `${ended(note.words)}${note.sameAs === null ? "" : ` Same problem as ${note.sameAs}.`}`,
      ),
    ]),
  );
}

const NONE = say.text("  ", say.skip("none noted"));

/** `corrections list`: the exit code. */
export async function list(
  key: string | null,
  d: Pick<Deps, "tickets" | "store" | "out">,
): Promise<number> {
  if (key === null) {
    if (!d.store) {
      d.out(say.mark("fail", "Name a ticket: lunamill corrections list N"));
      return 1;
    }
    const kept = d.store.read().kept.map(asNote);
    d.out(say.heading("This session"));
    d.out(say.BLANK);
    for (const line of kept.length ? rows(kept) : [NONE]) d.out(line);
    return 0;
  }
  const k = d.tickets.key(key);
  let ticket;
  try {
    ticket = await d.tickets.read(k);
  } catch (error) {
    if (error instanceof NotFoundError) {
      d.out(say.mark("fail", `${d.tickets.ref(k)} was not found.`));
      return 1;
    }
    throw error;
  }
  const found = ticket.record.find((e) => e.markers.includes(MARK));
  const notes = found ? parse(found.text) : [];
  d.out(say.text(say.name(d.tickets.ref(k)), `  ${ticket.title}`));
  d.out(say.BLANK);
  for (const line of notes.length ? rows(notes) : [NONE]) d.out(line);
  return 0;
}

// ------------------------------------------------------------ The command

/** The words of `corrections add`, or the exit code and line of a usage
 * that is wrong. */
export function parseAdd(
  argv: string[],
): Asked | { code: number; line: string } {
  const words: string[] = [];
  let sameAs: number | null = null;
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i]!;
    if (word === "--same-as") {
      const value = argv[++i];
      if (value === undefined || !/^\d+$/.test(value))
        return {
          code: 2,
          line: 'Usage: lunamill corrections add [N] [--same-as K] "WHAT"',
        };
      sameAs = Number(value);
    } else words.push(word);
  }
  // One word that reads as a key, and no words, names N with no WHAT.
  const keyLike = (w: string) =>
    /^[#\w.-]*\d[#\w.-]*$/.test(w) && !/\s/.test(w);
  const [key, what] =
    words.length >= 2
      ? [words[0]!, words.slice(1).join(" ")]
      : words.length === 1 && keyLike(words[0]!)
        ? [words[0]!, ""]
        : [null, words[0] ?? ""];
  if (words.length > 2)
    return {
      code: 2,
      line: 'Usage: lunamill corrections add [N] [--same-as K] "WHAT"',
    };
  if (clean(what) === "")
    return {
      code: 2,
      line: `Say what was wrong: lunamill corrections add ${key ?? "N"} "WHAT"`,
    };
  return { key, sameAs, what };
}

async function adapters() {
  const { loadSettings } = await import("./config.mts");
  const { openTickets } = await import("./tickets/index.mts");
  const { openCodeHost } = await import("./code-host/index.mts");
  const { ownLinks } = await import("./lib/pull-tickets.mts");
  const settings = await loadSettings();
  const { repository } = settings;
  const { tickets } = await openTickets(settings, {
    repository,
    board: settings.tickets.board,
  });
  const codeHost = openCodeHost(repository, settings.codeHost.type);
  return { tickets, codeHost, own: ownLinks(settings) };
}

/** The session's file and clock, or none outside a session. */
export async function sessionOf(
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ store: Store | null; clock: Clock | null }> {
  const session = env.CLAUDE_CODE_SESSION_ID;
  if (!session) return { store: null, clock: null };
  const { readClock } = await import("./lib/clock.mts");
  const { notesPath, readNotes, writeNotes } =
    await import("./lib/session-corrections.mts");
  let path: string;
  try {
    path = notesPath(session);
  } catch {
    return { store: null, clock: null };
  }
  let clock: Clock | null = null;
  try {
    clock = readClock(session);
  } catch {
    clock = null;
  }
  return {
    clock,
    store: { read: () => readNotes(path), write: (n) => writeNotes(path, n) },
  };
}

/** Moves the session's kept notes to a ticket or a pull request, for a
 * command that has just claimed, started refining, or opened one. Never
 * throws, and prints only on standard error. */
export async function moveFromSession(
  to: { ticket: Key } | { pull: number },
  d: { tickets?: TicketsUsed; codeHost?: HostUsed; notes?: Store | null },
  env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  try {
    const store =
      d.notes === undefined ? (await sessionOf(env)).store : d.notes;
    if (!store || store.read().kept.length === 0) return;
    const place =
      "ticket" in to
        ? d.tickets && ticketPlace(to.ticket, d.tickets)
        : d.codeHost && pullPlace(to.pull, d.codeHost);
    if (!place) return;
    await moveKept(place, store, say.plainPrinter(process.stderr));
  } catch {
    // The command's own work is what matters.
  }
}

const branchHere = () => {
  try {
    return execFileSync("git", ["branch", "--show-current"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
};

/** `lunamill corrections add` and `lunamill corrections list`. */
export async function run(argv: string[]): Promise<number> {
  const [sub, ...rest] = argv;
  const { out, err } = say.printersFor(`corrections ${sub ?? ""}`.trim());
  try {
    if (sub === "add") {
      const asked = parseAdd(rest);
      if ("code" in asked) {
        out(say.mark("fail", asked.line));
        return asked.code;
      }
      const { store, clock } = await sessionOf();
      return await add(asked, {
        ...(await adapters()),
        store,
        clock,
        branch: branchHere,
        out,
        err,
      });
    }
    if (sub === "list" && rest.length <= 1) {
      const { store } = await sessionOf();
      const { tickets } = await adapters();
      return await list(rest[0] ?? null, { tickets, store, out });
    }
    err(
      say.text(
        'Usage: lunamill corrections add [N] [--same-as K] "WHAT" | lunamill corrections list [N]',
      ),
    );
    return 2;
  } catch (error) {
    // As `lunamill ticket comment` refuses a bare tag: the reason alone.
    err(
      say.text(
        say.asIs(error instanceof Error ? error.message : String(error)),
      ),
    );
    return 1;
  }
}
