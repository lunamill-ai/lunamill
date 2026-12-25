// `lunamill telemetry report`: reads GitHub's record of the repository's
// tickets, moves to Ready, pull requests, and CI runs, and sends lunamill.ai
// what it says. Every run sends everything in its window again, each event
// with an ID made from its fact, so the app stores each once, and a failed
// run, a dropped schedule, or an app too old to know an event needs nothing
// more than the next run.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EventType, TelemetryEvent } from "@lunamill-ai/telemetry";
import type {
  CodeHost,
  PullHistory,
  WorkflowRun,
} from "../code-host/types.mts";
import { installedVersion } from "../lib/docs-page.mts";
import type { Tickets } from "../tickets/types.mts";
import { loadTelemetry, type Emitted } from "./emit.mts";
import { UNSENT_KINDS } from "./publish.mts";
import { pullEvents, readRuns } from "./pulls.mts";
import { send } from "./send.mts";
import { apiUrl, paused, telemetryKey } from "./settings.mts";
import { Spool } from "./spool.mts";
import {
  movesOf,
  readyEvents,
  stateEvents,
  type Move,
} from "./ticket-states.mts";

type Env = Record<string, string | undefined>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far back ticket states and moves to Ready are sent, every run. */
export const TICKET_DAYS = 180;
/** How far back pull requests and CI runs are read, unless told. */
const PULL_DAYS = 14;

/** What the command reads from: the repository's ticket system, its board,
 * and its code host. */
export type Reporting = {
  tickets: Tickets;
  codeHost: CodeHost;
  repository: string;
  /** Whether the repository's config lets its usage be sent. */
  telemetry: boolean;
  /** The ticket system, as `tickets.type` names it. */
  type: string;
  /** The lunamill label's name in this repository. */
  label: string;
  /** The board's number, or null with the board part off. */
  board: number | null;
  /** The board's Ready columns, as the settings name them. */
  ready: readonly string[] | null;
};

export type ReportDeps = {
  env: Env;
  fetch: typeof fetch;
  now: () => number;
  out: (line: string) => void;
  err: (line: string) => void;
  open: () => Promise<Reporting>;
};

/** The repository's ticket system and code host, as its settings name
 * them. */
export async function openFromSettings(): Promise<Reporting> {
  const { loadSettings } = await import("../config.mts");
  const { openTickets } = await import("../tickets/index.mts");
  const { openCodeHost } = await import("../code-host/index.mts");
  const settings = await loadSettings();
  const { tickets } = await openTickets(settings, {
    repository: settings.repository,
    board: settings.tickets.board,
  });
  return {
    tickets,
    codeHost: openCodeHost(settings.repository, settings.codeHost.type),
    repository: settings.repository,
    telemetry: settings.telemetry.enabled,
    type: settings.tickets.type,
    label: settings.tickets.labels.lunamill,
    board: settings.tickets.board,
    ready: settings.tickets.columns.ready ?? null,
  };
}

const reasonOf = (error: unknown) =>
  (
    (error instanceof Error ? error.message : String(error)).split("\n")[0] ??
    ""
  ).replace(/\.+$/, "");

/** The moves to Ready: in GitHub Actions, as the board sync's job read them
 * with the board's token; elsewhere, read with the person's sign-in once it
 * can see the board. Null when there are none to read; a string when the
 * read failed, saying why. */
async function readMoves(
  o: Reporting,
  env: Env,
  since: Date,
): Promise<Move[] | null | string> {
  if (env.GITHUB_ACTIONS === "true") {
    switch (env.LUNAMILL_BOARD_SYNC) {
      case "success": {
        const moves = movesOf(env.LUNAMILL_READY_MOVES);
        return moves
          ? moves.filter((m) => Date.parse(m.at) >= since.getTime())
          : "the board sync did not hand them over";
      }
      case "failure":
        return "the board sync failed";
      default:
        return null;
    }
  }
  if (o.board === null || !o.ready || !o.tickets.readyMoves || !o.tickets.board)
    return null;
  try {
    await o.tickets.board.read();
  } catch {
    return `your sign-in can't see board ${o.board}`;
  }
  try {
    return await o.tickets.readyMoves({
      label: o.label,
      since,
      columns: o.ready,
    });
  } catch (error) {
    return reasonOf(error);
  }
}

const KINDS: [EventType, string, string][] = [
  ["ticket.state", "ticket state", "ticket states"],
  ["ticket.status", "move to Ready", "moves to Ready"],
  ["pr.state", "pull request state", "pull request states"],
  ["ci.run", "CI run", "CI runs"],
];

const counted = (n: number, one: string, many: string) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

function listed(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

type Kept = { events: TelemetryEvent[]; runs: number };

/** `Sent N events: ...`, each kind with any events, in a fixed order, and
 * what cloud runs kept last. */
function sentLine(
  events: Emitted[],
  kept: Kept,
  accepted: number,
  rejected: number,
) {
  const kinds = KINDS.flatMap(([type, one, many]) => {
    const n = events.filter((e) => e.type === type).length;
    return n > 0 ? [counted(n, one, many)] : [];
  });
  if (kept.events.length > 0)
    kinds.push(
      `${kept.events.length.toLocaleString("en-US")} kept from ${counted(kept.runs, "cloud run", "cloud runs")}`,
    );
  const total = events.length + kept.events.length;
  return (
    `Sent ${counted(total, "event", "events")}: ${listed(kinds)}. ` +
    `${accepted.toLocaleString("en-US")} ${accepted === 1 ? "was" : "were"} new to app.lunamill.ai.` +
    (rejected > 0 ? ` It rejected ${rejected.toLocaleString("en-US")}.` : "")
  );
}

function option(argv: string[], name: string): number | null | undefined {
  const i = argv.indexOf(name);
  if (i === -1) return undefined;
  const n = Number(argv[i + 1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function report(argv: string[], d: ReportDeps): Promise<number> {
  const pr = option(argv, "--pr");
  const days = option(argv, "--days");
  if (
    pr === null ||
    days === null ||
    (pr !== undefined && days !== undefined)
  ) {
    d.err("Usage: lunamill telemetry report [--pr N | --days D]");
    return 2;
  }
  const off = () => {
    d.out("Telemetry is off: sent nothing.");
    return 0;
  };
  const key = telemetryKey(d.env);
  if (paused(d.env) || !key) return off();
  const o = await d.open();
  if (!o.telemetry) return off();
  const t = await loadTelemetry();
  const failed: string[] = [];
  const fail = (what: string, reason: string) =>
    failed.push(`✗ Could not read ${what}: ${reason}.`);
  const ticketsSince = new Date(d.now() - TICKET_DAYS * DAY_MS);
  const pullsSince = new Date(d.now() - (days ?? PULL_DAYS) * DAY_MS);
  const where = { repo: o.repository, ids: t };
  const events: Emitted[] = [];

  try {
    const states = await o.tickets.states({
      label: o.label,
      since: ticketsSince,
    });
    events.push(
      ...stateEvents(states, {
        ...where,
        type: o.type,
        home: (k) => o.tickets.home(k),
      }),
    );
  } catch (error) {
    fail("the ticket states", reasonOf(error));
  }

  const moves = await readMoves(o, d.env, ticketsSince);
  if (typeof moves === "string") fail("the board's moves", moves);
  else if (moves) events.push(...readyEvents(moves, where));

  let histories: PullHistory[] | null = null;
  try {
    histories =
      pr !== undefined
        ? [await o.codeHost.pullHistory(pr)]
        : await o.codeHost.pullHistories(pullsSince.toISOString());
  } catch (error) {
    fail("the pull requests", reasonOf(error));
  }
  if (histories) {
    let runs = new Map<number, WorkflowRun[]>();
    if (histories.length > 0)
      try {
        runs = await readRuns(
          o.codeHost,
          pr !== undefined
            ? { branch: histories[0]!.branch }
            : { since: pullsSince.toISOString() },
          histories,
        );
      } catch (error) {
        fail("the CI runs", reasonOf(error));
      }
    for (const history of histories)
      events.push(
        ...pullEvents({ history, runs: runs.get(history.number) ?? [] }, where),
      );
  }

  const cloud = d.env.GITHUB_ACTIONS === "true";
  // A spool of its own, removed after, so nothing is left for a later run
  // and nothing waiting on the machine goes with it.
  const dir = mkdtempSync(join(tmpdir(), "lunamill-report-"));
  const kept: Kept = { events: [], runs: 0 };
  if (cloud && pr === undefined)
    try {
      const folders = await o.codeHost.keptFiles({
        names: UNSENT_KINDS.map((kind) => `lunamill-unsent-${kind}`),
        since: pullsSince.toISOString(),
        dir: join(dir, "kept"),
      });
      const unread: string[] = [];
      for (const folder of folders)
        try {
          const read = JSON.parse(
            readFileSync(join(folder.dir, "events.json"), "utf8"),
          ) as unknown;
          if (!Array.isArray(read)) throw new Error("not a list of events");
          // One the schema no longer takes is left out: the app would
          // refuse it, every day the file lasts.
          const valid = read.flatMap((e) => {
            const checked = t.validateEvent(e);
            return checked.ok ? [checked.event] : [];
          });
          if (valid.length > 0) kept.runs++;
          kept.events.push(...valid);
        } catch (error) {
          unread.push(`run ${folder.run}: ${reasonOf(error)}`);
        }
      if (unread.length > 0) fail("the kept cloud runs", unread.join("; "));
    } catch (error) {
      fail("the kept cloud runs", reasonOf(error));
    }

  for (const line of failed) d.err(line);
  const code = failed.length > 0 ? 1 : 0;
  if (events.length + kept.events.length === 0) {
    rmSync(dir, { recursive: true, force: true });
    d.out("No events to send.");
    return code;
  }
  const version = installedVersion();
  try {
    const spool = new Spool(join(dir, "spool"));
    for (const e of events) {
      const checked = t.validateEvent({
        v: t.SCHEMA_VERSION,
        where: cloud ? "cloud" : "local",
        lunamill: version,
        skills: null,
        ...e,
      });
      if (!checked.ok) throw new Error(`${e.type}: ${checked.reason}`);
      spool.add(checked.event, d.now());
    }
    for (const e of kept.events) spool.add(e, d.now());
    const sent = await send(
      {
        spool,
        url: apiUrl(d.env),
        key: key.key,
        version,
        now: d.now,
        fetch: d.fetch,
        timeoutMs: 60_000,
      },
      true,
    );
    if (sent.state === "failed") {
      d.err(
        `✗ ${sent.reason}. Sent ${counted(sent.sent, "event", "events")} before it.`,
      );
      return 1;
    }
    if (sent.state === "sent")
      d.out(sentLine(events, kept, sent.accepted, sent.rejected));
    return code;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
