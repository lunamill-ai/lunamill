#!/usr/bin/env node
// Start a build in GitHub Actions for each card the owner moves to Ready. A board owned
// by a user account sends no event, so this reads it once a minute. It runs
// as a worker on a server the repository's owner hosts, or, with `--once`,
// as one pass of a scheduled workflow, which reads the board and the Ready
// column from the settings in its checkout and needs only the token. With
// `--once --preset FILE` that pass is an organization's: it reads them from
// the organization's preset, and starts the builds of every repository
// with a ticket in the Ready column of the one board.
//
// Hosted, its environment is LUNAMILL_SERVES and what it signs in with: its
// organization's app, or LUNAMILL_BOARD_TOKEN (a classic token with the
// repo and project scopes, or a fine-grained one that can also write
// Actions: it starts the workflow). It has no checkout, so at every pass it
// reads the settings a scheduled pass reads: for one repository
// (owner/name) from the lock on its default branch, and for a whole
// organization from the preset in its lunamill-config.
//
// Once started it never exits on its own: a host that deploys every
// component together can fail the whole deploy when a worker exits during
// a rollout. The one exit is at start, with nothing it could serve.
//
// It names the code host and the runner itself, GitHub and GitHub Actions,
// each over the `fetch` transport, since it runs with no `gh`.
import { TICKET_LABELS } from "./labels.mts";
import { BUILT } from "./tool-names.mts";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  columnsOf,
  loadSettings,
  readYaml,
  MAX_PER_HOUR,
  parseSettings,
  presetEntriesOf,
  CONFIG_FILE,
  SettingsError,
  type Settings,
} from "./config.mts";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import {
  DEFAULT_COLUMNS,
  cardOf,
  type Columns,
  entryFor,
  derive,
  markedComments,
  toSnapshot,
  type Board,
  type RepoSnapshot,
} from "./lib/work-status.mts";
import { githubCodeHost, githubOrganization } from "./code-host/github.mts";
import type { CodeHost } from "./code-host/types.mts";
import {
  LUNAMILL_WORKFLOW,
  githubActionsRunner,
} from "./runner/github-actions.mts";
import type { Runner } from "./runner/types.mts";
import { DEFAULT_TICKETS, openSystem } from "./tickets/index.mts";
import type { Registry } from "./tools.mts";
import { HttpError, fetchTransport, statusOf } from "./tickets/transport.mts";
import { isSingleFile, packageVersion } from "./lib/package-root.mts";
import {
  boardOf,
  CredentialError,
  need,
  type Key,
  type Tickets,
} from "./tickets/types.mts";
import { byBoard } from "./lib/next-tickets.mts";
import { linkPulls, ownLinks } from "./lib/pull-tickets.mts";
import * as say from "./lib/output.mts";
import { BOARD_TOKEN, signInWith, type AppToken } from "./poller-sign-in.mts";
import type { Pinned } from "./preset.mts";
import { oldPathOf, readEitherAsync } from "./lib/old-layout.mts";

/** The image each release publishes the hosted poller as. */
export const POLLER_IMAGE = "ghcr.io/lunamill-ai/lunamill-poller";

/** The variables a hosted poller read before it read the settings. */
const RETIRED = [
  "LUNAMILL_BOARD_OWNER",
  "LUNAMILL_BOARD_NUMBER",
  "LUNAMILL_READY_COLUMN",
  "LUNAMILL_LABEL",
  "LUNAMILL_MAX_PER_HOUR",
];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const FIRE_LIMIT = MAX_PER_HOUR;
const FIRE_TIMEOUT_MS = 30_000;

/** The open issues the shared derivation puts in Ready, in key order. */
export function selectToStart(
  snapshot: RepoSnapshot,
  board: Board,
  columns: Columns = DEFAULT_COLUMNS,
): Key[] {
  return snapshot.issues
    .filter(
      (issue) =>
        issue.finishedAt === null &&
        derive(
          issue,
          cardOf(board, issue.key, columns),
          snapshot.pulls,
          columns,
        ).status === "Ready",
    )
    .map((issue) => issue.key)
    .sort(byBoard(board));
}

export function startMarker(): string {
  return `st_${randomBytes(6).toString("hex")}`;
}

/** The columns `tick` reads a board by: the defaults, with the column
 * that approves a build from LUNAMILL_READY_COLUMN, which `readConfig`
 * requires and each pass sets from its settings. */
export function columnsFrom(env: Record<string, string | undefined>): Columns {
  return {
    ...DEFAULT_COLUMNS,
    Ready: [env.LUNAMILL_READY_COLUMN!.trim()],
  };
}

/** What a refused dispatch's comment says GitHub answered: the status, and
 * the answer's message or else the status text. */
export function dispatchFailure(error: unknown): {
  status: string;
  reason: string;
} {
  if (error instanceof HttpError)
    return {
      status: String(error.status),
      reason: error.reason || "no reason given",
    };
  const status = statusOf(error);
  return {
    status: status === null ? "nothing" : String(status),
    reason: error instanceof Error ? error.message : String(error),
  };
}

/** When each build started in the past hour went out, read from the start
 * comments on the tickets, so the count holds across a scheduled run and a
 * restart, neither of which keeps it in memory. */
export function recentStarts(issues: RepoSnapshot["issues"], now: number) {
  return issues
    .flatMap((issue) => markedComments(issue.record))
    .filter((m) => m.marker.kind === "started")
    .map((m) => Date.parse(m.at))
    .filter((at) => now - at < HOUR);
}

/** Whether another fire fits in the rolling hour, given when the recent ones
 * went out. */
export function capAllows(
  fired: number[],
  now: number,
  max: number = FIRE_LIMIT,
): boolean {
  return fired.filter((at) => now - at < HOUR).length < max;
}

/** A minute between reads, and ten once ten in a row have failed. */
export function nextDelay(failuresInARow: number): number {
  return failuresInARow >= 10 ? 10 * MINUTE : MINUTE;
}

export type Config = {
  owner: string;
  number: number;
  githubToken: string;
  /** How many builds it starts in any one hour. */
  maxPerHour: number;
};

export function readConfig(
  env: Record<string, string | undefined>,
): Config | { missing: string[] } | { wrong: string } {
  const names = [
    "LUNAMILL_BOARD_OWNER",
    "LUNAMILL_BOARD_NUMBER",
    "LUNAMILL_BOARD_TOKEN",
    "LUNAMILL_READY_COLUMN",
  ];
  const missing = names.filter((name) => !env[name]?.trim());
  if (missing.length) return { missing };
  const max = env.LUNAMILL_MAX_PER_HOUR?.trim();
  const maxPerHour = max ? Number(max) : FIRE_LIMIT;
  if (!/^\d+$/.test(String(maxPerHour)) || maxPerHour < 1)
    return {
      wrong: "LUNAMILL_MAX_PER_HOUR must be a whole number, 1 or more",
    };
  return {
    owner: env.LUNAMILL_BOARD_OWNER!,
    number: Number(env.LUNAMILL_BOARD_NUMBER),
    githubToken: env.LUNAMILL_BOARD_TOKEN!,
    maxPerHour,
  };
}

export type State = {
  failuresInARow: number;
  lastHeartbeat: number;
  /** The hosted poller's reason not to poll, while one holds. */
  reason?: string | null;
  /** The hosted poller's last `settings from` line. */
  settingsLine?: string;
  /** Whether the hosted poller has looked for the variables it no longer
   * reads. */
  retiredChecked?: boolean;
  /** The app's token, while it lasts. */
  app?: AppToken;
  /** What the code host said the name it serves is: an organization, or
   * the reason it can't be served. */
  account?: { reason: string | null };
  /** The last line an organization's poller logged for each repository. */
  lines?: Map<string, string>;
};

export type Deps = {
  /** The repository whose issues it starts, as owner/name; for an
   * organization, the one that holds its preset. */
  repository: string;
  /** The organization a hosted poller serves, when it is not one
   * repository's. */
  organization?: string;
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  now: () => number;
  log: (line: string) => void;
  marker: () => string;
  /** The repository's default branch, read from GitHub once the poller is
   * running; a dispatch runs on it. */
  defaultBranch?: string;
  /** The ticket system to read, its settings under `tickets`, and whether
   * the code host's links are its own, from the settings; the default
   * system when not given. */
  ticketSystem?: {
    type: string;
    options: Record<string, unknown>;
    own: boolean;
  };
  /** The ticket systems to open it from; Lunamill's own unless given. */
  systems?: Registry["tickets"];
  /** Lunamill's own version; the package's unless given. */
  version?: string;
};

const HOSTED = { type: DEFAULT_TICKETS, options: {}, own: true };

/** The code host and a reader of any repository's files, over the
 * `fetch` transport: what the hosted poller needs before it knows the
 * board. */
function reader(d: Deps, token: string) {
  const transport = fetchTransport({
    token,
    fetch: d.fetch,
    timeoutMs: FIRE_TIMEOUT_MS,
    userAgent: "ready-poller",
  });
  return {
    transport,
    codeHost: githubCodeHost({ transport, repository: d.repository }),
    /** A file's text on the default branch of any repository the token
     * reads, or null when it has none. */
    file: (repository: string, path: string) => {
      const [owner, name] = repository.split("/") as [string, string];
      return githubOrganization({ transport, name: owner }).file(name, path);
    },
  };
}

/** The ticket system, the code host, and the runner, over the `fetch`
 * transport. */
export async function sources(d: Deps, c: Config) {
  const { transport, codeHost, file } = reader(d, c.githubToken);
  const system = d.ticketSystem ?? HOSTED;
  return {
    tickets: await openSystem(
      d.systems ?? (await import("./tools.mts")).TOOLS.tickets,
      system.type,
      system.options,
      { repository: d.repository, board: c.number, boardOwner: c.owner },
      null,
      { transport },
      d.env,
    ),
    codeHost,
    runner: githubActionsRunner({ transport, repository: d.repository }),
    file,
  };
}

/** The `builds.trigger` in effect in a repository, from its default
 * branch: its own settings file's key, else what its lock records, which
 * `lunamill sync` combined from its presets, its choices, and the default.
 * Null when the file is missing or cannot be read, or when it sets none
 * and the lock cannot say: one missing, unreadable, from a release that
 * recorded no settings, or not pinning a preset the file lists. */
async function triggerInEffect(
  read: (path: string) => Promise<string | null>,
): Promise<string | null> {
  try {
    const found = await readEitherAsync(read, CONFIG_FILE);
    if (found === null) return null;
    const { load } = await import("js-yaml");
    const own = load(found.text) as {
      builds?: { trigger?: unknown };
      presets?: unknown;
    } | null;
    const trigger = own?.builds?.trigger;
    if (typeof trigger === "string") return trigger;
    const P = await import("./preset.mts");
    const lockText = await read(
      found.path === CONFIG_FILE ? P.LOCK_FILE : oldPathOf(P.LOCK_FILE),
    );
    if (lockText === null) return null;
    const lock = P.readLock(lockText, load);
    const pinned = new Set(lock.presets.map((p) => p.name));
    if (presetEntriesOf(own?.presets).some((e) => !pinned.has(e.name)))
      return null;
    const inEffect = (lock.settings?.builds as { trigger?: unknown } | null)
      ?.trigger;
    return typeof inEffect === "string" ? inEffect : null;
  } catch {
    return null;
  }
}

async function readAll(tickets: Tickets, codeHost: CodeHost, d: Deps) {
  const [read, open] = await Promise.all([
    tickets.readAll({
      board: true,
      label: d.env.LUNAMILL_LABEL?.trim() || TICKET_LABELS.lunamill,
    }),
    codeHost.open(),
  ]);
  return {
    snapshot: toSnapshot(
      read,
      linkPulls(open, tickets, (d.ticketSystem ?? HOSTED).own),
      new Date(d.now()),
      [],
      columnsFrom(d.env),
    ),
    board: boardOf(read),
  };
}

/** Start a build of one ticket on the default branch. */
async function dispatch(
  runner: Runner,
  branch: string,
  issue: Key,
): Promise<{ ok: true } | { ok: false; status: string; reason: string }> {
  try {
    await runner.startBuild(issue, branch);
    return { ok: true };
  } catch (error) {
    return { ok: false, ...dispatchFailure(error) };
  }
}

/** One minute's work. It never throws: every failure is logged, and a failed
 * read counts toward the slower retry. */
export async function tick(d: Deps, state: State): Promise<void> {
  const config = readConfig(d.env);
  if ("missing" in config) {
    d.log(`not polling: ${config.missing.join(", ")} not set`);
    state.failuresInARow += 1;
    return;
  }
  if ("wrong" in config) {
    d.log(`not polling: ${config.wrong}`);
    state.failuresInARow += 1;
    return;
  }
  let tickets, codeHost, runner, read;
  try {
    ({ tickets, codeHost, runner } = await sources(d, config));
    read = await readAll(tickets, codeHost, d);
    state.failuresInARow = 0;
  } catch (error) {
    state.failuresInARow += 1;
    d.log(
      `read failed (${state.failuresInARow} in a row): ${error instanceof CredentialError ? error.message : String(error)}`,
    );
    return;
  }

  if (!d.defaultBranch) {
    try {
      d.defaultBranch = await codeHost.defaultBranch();
    } catch (error) {
      state.failuresInARow += 1;
      d.log(`default branch not read: ${String(error)}`);
      return;
    }
  }

  const columns = columnsFrom(d.env);
  const ready = selectToStart(read.snapshot, read.board, columns);
  // This pass's own start comments are not in what it read, so it adds them.
  const fired = recentStarts(read.snapshot.issues, d.now());
  if (d.now() - state.lastHeartbeat >= HOUR) {
    d.log(
      `heartbeat: ${ready.length} Ready card${ready.length === 1 ? "" : "s"}`,
    );
    state.lastHeartbeat = d.now();
  }

  for (const issue of ready) {
    const ref = tickets.ref(issue);
    try {
      const blockers = await tickets.blockers!.list(issue);
      const open = blockers.filter((b) => b.state === "open");
      if (open.length) {
        d.log(
          `${ref} waits on ${open.map((b) => tickets.ref(b.key)).join(", ")}`,
        );
        continue;
      }
    } catch (error) {
      d.log(
        `${ref} skipped: its blockers could not be read (${String(error)})`,
      );
      continue;
    }
    if (!capAllows(fired, d.now(), config.maxPerHour)) {
      d.log(
        `${ref} waits: ${config.maxPerHour} builds started in the last hour (builds.max-per-hour)`,
      );
      continue;
    }

    const marker = d.marker();
    try {
      await tickets.record.add(
        issue,
        entryFor({ kind: "started", marker }, columns),
      );
    } catch (error) {
      d.log(`${ref} not started: the start comment failed (${String(error)})`);
      continue;
    }
    fired.push(d.now());
    const outcome = await dispatch(runner, d.defaultBranch, issue);
    if (outcome.ok) {
      d.log(`${ref} started ${marker}: dispatched ${LUNAMILL_WORKFLOW}`);
      continue;
    }
    d.log(`${ref} dispatch failed: ${outcome.status} (${outcome.reason})`);
    try {
      await tickets.record.add(
        issue,
        entryFor(
          {
            kind: "dispatch-failed",
            issue: { key: issue, ref },
            status: outcome.status,
            reason: outcome.reason,
          },
          columns,
        ),
      );
    } catch (error) {
      d.log(`${ref} dispatch-failure comment failed (${String(error)})`);
    }
  }
}

/** What one scheduled pass reads from the settings: the board's number,
 * and the column that approves a build, each null when the settings have
 * none. */
export type OnceSettings = {
  board: number | null;
  ready: string | null;
  /** The name of the label on every ticket lunamill works on. */
  lunamill: string;
  /** How many builds it starts in any one hour; 20 unless given. */
  maxPerHour?: number;
  /** The settings' ticket system; the default one when not given. */
  ticketSystem?: Deps["ticketSystem"];
};

export function onceSettings(s: Settings): OnceSettings {
  return {
    board: s.tickets.board,
    ready: columnsOf(s).Ready?.[0] ?? null,
    lunamill: s.tickets.labels.lunamill,
    maxPerHour: s.builds.maxPerHour,
    ticketSystem: {
      type: s.tickets.type,
      options: s.tickets.options,
      own: ownLinks(s),
    },
  };
}

/** One pass, for a scheduled run: the board and the Ready column come from
 * the settings, the board's owner is the repository's, and only the token
 * comes from the environment. 1 when it read nothing or could not read. */
export async function once(s: OnceSettings, d: Deps): Promise<number> {
  const env = onceEnv(s, d, CONFIG_FILE);
  if (env === null) return 1;
  const state: State = { failuresInARow: 0, lastHeartbeat: d.now() };
  await tick(
    { ...d, env, ...(s.ticketSystem ? { ticketSystem: s.ticketSystem } : {}) },
    state,
  );
  return state.failuresInARow > 0 ? 1 : 0;
}

/** The environment `tick` reads, from what `file` set, or null once it has
 * logged that `file` names no board or no Ready column. */
function onceEnv(s: OnceSettings, d: Deps, file: string): Deps["env"] | null {
  if (s.board === null) {
    d.log(`No board to read: tickets.board is not set in ${file}.`);
    return null;
  }
  if (s.ready === null) {
    d.log(`No card can start a build: the Ready column is none in ${file}.`);
    return null;
  }
  return envOf(s, d);
}

/** The environment `tick` reads, from settings that name a board and a
 * Ready column. The board's owner is the repository's. */
function envOf(s: OnceSettings, d: Deps): Deps["env"] {
  return {
    ...d.env,
    LUNAMILL_BOARD_OWNER: d.repository.split("/")[0],
    LUNAMILL_BOARD_NUMBER: String(s.board),
    LUNAMILL_READY_COLUMN: s.ready!,
    LUNAMILL_LABEL: s.lunamill,
    LUNAMILL_MAX_PER_HOUR: String(s.maxPerHour ?? FIRE_LIMIT),
  };
}

/** The settings the hosted poller uses, from a lock's `settings` or a
 * preset, and nothing else: a key or value it does not use, from a newer release or
 * not, is left out before they are checked. */
function used(raw: Record<string, unknown>): Record<string, unknown> {
  const isObj = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  const pick = (o: unknown, keys: readonly string[]) =>
    isObj(o)
      ? Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))
      : {};
  const tickets = isObj(raw.tickets) ? raw.tickets : {};
  const type = isObj(tickets.type) ? tickets.type.type : tickets.type;
  const options = typeof type === "string" ? (BUILT.tickets[type] ?? []) : [];
  const columns = pick(tickets.columns, ["ready"]);
  const labels = pick(tickets.labels, ["lunamill"]);
  return {
    ...pick(raw, ["version", "repository"]),
    tickets: {
      ...pick(tickets, ["type", "board", ...options]),
      ...(Object.keys(columns).length ? { columns } : {}),
      ...(Object.keys(labels).length ? { labels } : {}),
    },
    builds: pick(raw.builds, ["trigger", "max-per-hour"]),
  };
}

/** What the hosted poller reads from the lock's text on `branch`: the
 * settings, or why it polls nothing. `own` is its own version, named
 * beside the lock's when a setting it uses can't be read. */
export async function hostedSettings(
  text: string,
  repository: string,
  branch: string,
  own: string,
  file?: string,
): Promise<{ settings: OnceSettings } | { reason: string }> {
  const { load } = await import("js-yaml");
  const P = await import("./preset.mts");
  const fault = (words: string, written: string) =>
    `${file ?? P.LOCK_FILE} on ${branch}: ${words}${
      written && written !== own
        ? ` (written by Lunamill ${written}, and this poller is ${own}: run ${POLLER_IMAGE}:${written})`
        : ""
    }`;
  let lock: ReturnType<typeof P.readLock>;
  try {
    lock = P.readLock(text, load);
  } catch (e) {
    return { reason: fault((e as Error).message.split("\n")[0]!, "") };
  }
  if (P.followsOrganization(lock.presets, repository)) {
    const owner = repository.split("/")[0];
    return {
      reason: `${repository} follows the preset in ${owner}/${P.CONFIG}, so the poller for ${owner} starts its builds. To host that one, set LUNAMILL_SERVES=${owner}`,
    };
  }
  if (!lock.settings)
    return {
      reason: fault(
        P.staleMessages.earlier.slice(P.LOCK_FILE.length + 1),
        lock.version,
      ),
    };
  let s: Settings;
  try {
    s = parseSettings(used(lock.settings), () => true, undefined, {
      partial: true,
    });
  } catch (e) {
    if (!(e instanceof SettingsError)) throw e;
    return {
      reason: fault(e.message.replace(`${CONFIG_FILE}: `, ""), lock.version),
    };
  }
  if (s.builds.trigger !== "own-server")
    return {
      reason: `builds.trigger is ${s.builds.trigger} on ${branch}, not own-server`,
    };
  const settings = onceSettings(s);
  if (settings.board === null)
    return { reason: `tickets.board is not set on ${branch}` };
  if (settings.ready === null)
    return {
      reason: fault(
        "tickets.columns.ready: no column shows ready, so nothing would start a build: name one, or set builds.trigger to manual",
        lock.version,
      ),
    };
  return { settings };
}

/** Logs why the hosted poller polls nothing: at the first pass where the
 * reason holds, and then in its hourly heartbeat. */
function notPolling(d: Deps, state: State, reason: string): void {
  if (reason !== state.reason) {
    d.log(`not polling: ${reason}`);
    state.lastHeartbeat = d.now();
  } else if (d.now() - state.lastHeartbeat >= HOUR) {
    d.log(`heartbeat: not polling: ${reason}`);
    state.lastHeartbeat = d.now();
  }
  state.reason = reason;
}

function readFailed(d: Deps, state: State, error: unknown): void {
  state.failuresInARow += 1;
  d.log(
    `read failed (${state.failuresInARow} in a row): ${error instanceof CredentialError ? error.message : String(error)}`,
  );
}

/** `d` with the token this pass signs in with, or null once it has logged
 * why there is none. A token the code host refuses is not kept. */
async function signedIn(d: Deps, state: State): Promise<Deps | null> {
  let signed: Awaited<ReturnType<typeof signInWith>>;
  try {
    signed = await signInWith({
      serves: d.organization ?? d.repository,
      fetch: d.fetch,
      env: d.env,
      now: d.now,
      kept: state.app,
    });
  } catch (error) {
    readFailed(d, state, error);
    return null;
  }
  if ("reason" in signed) {
    state.failuresInARow += 1;
    notPolling(d, state, signed.reason);
    return null;
  }
  state.app = signed.app;
  return {
    ...d,
    env: { ...d.env, [BOARD_TOKEN]: signed.token },
    fetch: async (input, init) => {
      const response = await d.fetch(input, init);
      if (response.status === 401) state.app = undefined;
      return response;
    },
  };
}

/** Names the variables set that the hosted poller no longer reads, once. */
function nameRetired(d: Deps, state: State, branch: string): void {
  if (state.retiredChecked) return;
  state.retiredChecked = true;
  const set = RETIRED.filter((name) => d.env[name]?.trim());
  if (set.length)
    d.log(
      `${set.join(", ")} ${set.length === 1 ? "is" : "are"} no longer read: the config on ${branch} is. Take ${set.length === 1 ? "it" : "them"} out of the poller's environment.`,
    );
}

/** Logs the settings a hosted poller read, when they differ from the last
 * it logged. `each` ends the line. */
function logSettings(
  d: Deps,
  state: State,
  s: OnceSettings,
  from: string,
  each = "",
): void {
  const line = `config from ${from}: board ${s.board}, ready column "${s.ready}", label "${s.lunamill}", ${s.maxPerHour ?? FIRE_LIMIT} builds an hour${each}`;
  if (line !== state.settingsLine) d.log(line);
  state.settingsLine = line;
}

/** One pass of the hosted poller for one repository: the settings from the
 * lock on the default branch, then the board as `tick` reads it. It never
 * throws. */
export async function hosted(own: Deps, state: State): Promise<void> {
  const d = await signedIn(own, state);
  if (d === null) return;
  const { codeHost, file } = reader(d, d.env[BOARD_TOKEN]!);
  if (!d.defaultBranch) {
    try {
      own.defaultBranch = d.defaultBranch = await codeHost.defaultBranch();
    } catch (error) {
      state.failuresInARow += 1;
      d.log(`default branch not read: ${String(error)}`);
      return;
    }
  }
  const branch = d.defaultBranch;
  nameRetired(d, state, branch);
  const { LOCK_FILE } = await import("./preset.mts");
  let found: { path: string; text: string } | null;
  try {
    found = await readEitherAsync(
      (path) => file(d.repository, path),
      LOCK_FILE,
    );
  } catch (error) {
    readFailed(d, state, error);
    return;
  }
  const read =
    found === null
      ? {
          reason: `no ${LOCK_FILE} on ${branch} yet. Merge the pull request that sets Lunamill up.`,
        }
      : await hostedSettings(
          found.text,
          d.repository,
          branch,
          d.version ?? packageVersion(),
          found.path,
        );
  if ("reason" in read) {
    // A pass that goes on to poll leaves the count to `tick`, which resets
    // it only once the board reads.
    state.failuresInARow = 0;
    notPolling(d, state, read.reason);
    return;
  }
  state.reason = null;
  const s = read.settings;
  logSettings(d, state, s, `${found!.path} on ${branch}`);
  await tick(
    {
      ...d,
      env: envOf(s, d),
      ...(s.ticketSystem ? { ticketSystem: s.ticketSystem } : {}),
    },
    state,
  );
}

/** What a pass for an organization reads from its preset's text, parsed
 * as a repository that follows only that preset would read it. Throws a
 * SettingsError that names `file`. */
export async function presetSettings(
  text: string,
  file: string,
  repository: string,
): Promise<OnceSettings> {
  const { load } = await import("js-yaml");
  const { parsePreset } = await import("./preset.mts");
  const raw = parsePreset(text, file, load);
  return onceSettings(
    parseSettings({ ...raw, repository }, () => true, undefined, {
      preset: true,
    }),
  );
}

/** The repositories with a ticket in the Ready column of an organization's
 * board, and a reader of their files. */
async function readyOn(
  d: Deps & { ticketSystem: NonNullable<Deps["ticketSystem"]> },
  config: Config,
  ready: string,
) {
  const { tickets, file } = await sources(d, config);
  const board = need(tickets, "board");
  if (!board.readyRepositories)
    throw new Error(
      `the ${d.ticketSystem.type} ticket system cannot list a board's repositories`,
    );
  return {
    repositories: await board.readyRepositories(config.number, ready),
    file,
  };
}

/** One pass for an organization: the board `file`'s preset names is read
 * once for the repositories with a ticket in its Ready column, and each
 * gets the pass `once` makes, with its own hourly cap. The board's owner
 * is the owner of `d.repository`, the repository that holds the preset.
 * A repository whose settings in effect set another `builds.trigger` is
 * left. 1 when the board could not be read. A repository that could not be read
 * is logged, as a warning in a workflow's run, and fails nothing: one
 * ticket in a repository the token does not reach would otherwise fail
 * every pass. */
export async function onceEach(
  s: OnceSettings,
  d: Deps,
  file: string,
): Promise<number> {
  const env = onceEnv(s, d, file);
  if (env === null) return 1;
  const config = readConfig(env);
  if ("missing" in config || "wrong" in config) {
    d.log(
      `not polling: ${"missing" in config ? `${config.missing.join(", ")} not set` : config.wrong}`,
    );
    return 1;
  }
  const all = { ...d, env, ticketSystem: s.ticketSystem ?? HOSTED };
  let repositories: string[];
  let fileOf: Awaited<ReturnType<typeof sources>>["file"];
  try {
    ({ repositories, file: fileOf } = await readyOn(all, config, s.ready!));
  } catch (error) {
    d.log(
      `read failed: ${error instanceof CredentialError ? error.message : String(error)}`,
    );
    return 1;
  }
  const warn = d.env.GITHUB_ACTIONS === "true";
  for (const repository of repositories) {
    // A repository that starts its builds another way, or by hand, is not
    // started from here as well.
    const trigger = await triggerInEffect((path) => fileOf(repository, path));
    if (trigger !== null && trigger !== "github-action") {
      d.log(
        `${repository}: builds.trigger is ${trigger} there, so its tickets are left`,
      );
      continue;
    }
    const state: State = { failuresInARow: 0, lastHeartbeat: d.now() };
    await tick(
      {
        ...all,
        repository,
        defaultBranch: undefined,
        // A failed read is counted before it is logged, so only its line
        // is the warning.
        log: (line) =>
          d.log(
            `${warn && state.failuresInARow > 0 ? WARNING : ""}${repository}: ${line}`,
          ),
      },
      state,
    );
  }
  return 0;
}

/** Why the name a poller serves can't be served, null for an
 * organization's, or undefined when the code host did not say. */
async function accountFault(
  name: string,
  d: Omit<Deps, "repository">,
): Promise<string | null | undefined> {
  const transport = fetchTransport({
    token: d.env[BOARD_TOKEN]?.trim() || null,
    fetch: d.fetch,
    timeoutMs: FIRE_TIMEOUT_MS,
    userAgent: "ready-poller",
  });
  try {
    const kind = await githubOrganization({ transport, name }).kind();
    if (kind === "organization") return null;
    return kind === "person"
      ? `${name} is a personal account. Set LUNAMILL_SERVES to one repository of it, such as ${name}/shop.`
      : `${name} is not an account GitHub knows. Set LUNAMILL_SERVES ${TO_SERVE}`;
  } catch {
    return undefined;
  }
}

/** What the hosted poller reads from an organization's preset, or why it
 * polls nothing. `file` names the preset, its repository, and its
 * branch. */
async function organizationSettings(
  text: string,
  file: string,
): Promise<{ settings: OnceSettings } | { reason: string }> {
  const { load } = await import("js-yaml");
  const P = await import("./preset.mts");
  let s: Settings;
  try {
    const raw = readYaml(text, file, load);
    const mine = used(
      typeof raw === "object" && raw !== null && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : {},
    );
    delete mine.repository;
    // Which repositories it serves is each one's own trigger in effect.
    delete (mine.builds as Record<string, unknown>).trigger;
    const fault = P.presetFaults(mine)[0];
    if (fault) return { reason: `${file}: ${fault.text}` };
    s = parseSettings(mine, () => true, undefined, { preset: true });
  } catch (e) {
    if (!(e instanceof SettingsError)) throw e;
    return { reason: e.message };
  }
  const settings = onceSettings(s);
  if (settings.board === null)
    return { reason: `tickets.board is not set in ${file}` };
  if (settings.ready === null)
    return {
      reason: `${file}: tickets.columns.ready: no column shows ready, so nothing would start a build: name one, or set builds.trigger to manual`,
    };
  return { settings };
}

/** Why an organization's hosted poller leaves a repository's tickets, or
 * null when it starts them. Throws when the repository can't be read. */
async function leftBy(
  organization: string,
  repository: string,
  d: Deps,
  file: (repository: string, path: string) => Promise<string | null>,
): Promise<string | null> {
  if (repository.split("/")[0]!.toLowerCase() !== organization.toLowerCase())
    return `is not one of ${organization}'s repositories, so its tickets are left`;
  const reads = new Map<string, Promise<string | null>>();
  const read = (path: string) => {
    if (!reads.has(path)) reads.set(path, file(repository, path));
    return reads.get(path)!;
  };
  const { load } = await import("js-yaml");
  const P = await import("./preset.mts");
  const lock = await readEitherAsync(read, P.LOCK_FILE);
  let pins: Pinned[] = [];
  if (lock)
    try {
      pins = P.readLock(lock.text, load).presets;
    } catch (e) {
      throw new Error(`${lock.path}: ${(e as Error).message.split("\n")[0]}`);
    }
  // A repository the token can't reach answers as one with no lock does.
  else
    await reader(
      { ...d, repository },
      d.env[BOARD_TOKEN]!,
    ).codeHost.defaultBranch();
  if (!P.followsOrganization(pins, repository))
    return `follows no preset of ${organization}/${P.CONFIG}, so its tickets are left`;
  const trigger = await triggerInEffect(read);
  if (trigger === "own-server") return null;
  return trigger === null
    ? "builds.trigger can't be read there, so its tickets are left"
    : `builds.trigger is ${trigger} there, so its tickets are left`;
}

/** One pass of the hosted poller for an organization: the settings from
 * the preset in its lunamill-config, then the board once, then the pass
 * `tick` makes for each repository it serves. It never throws. */
export async function hostedEach(own: Deps, state: State): Promise<void> {
  const organization = own.organization!;
  if (!state.account) {
    const reason = await accountFault(organization, own);
    if (reason !== undefined) state.account = { reason };
  }
  if (state.account?.reason) {
    notPolling(own, state, state.account.reason);
    return;
  }
  const d = await signedIn(own, state);
  if (d === null) return;
  const { PRESET_FILE } = await import("./preset.mts");
  const { codeHost, file } = reader(d, d.env[BOARD_TOKEN]!);
  const where = () => `${d.repository} on ${d.defaultBranch}`;
  let text: string | null;
  try {
    own.defaultBranch = d.defaultBranch ??= await codeHost.defaultBranch();
    nameRetired(d, state, d.defaultBranch);
    text = await file(d.repository, PRESET_FILE);
  } catch (error) {
    readFailed(d, state, error);
    return;
  }
  const read =
    text === null
      ? {
          reason: `no ${PRESET_FILE} in ${where()} yet. An owner of ${organization} runs lunamill init --org`,
        }
      : await organizationSettings(text, `${PRESET_FILE} in ${where()}`);
  if ("reason" in read) {
    state.failuresInARow = 0;
    notPolling(d, state, read.reason);
    return;
  }
  state.reason = null;
  const s = read.settings;
  logSettings(
    d,
    state,
    s,
    `${PRESET_FILE} in ${where()}`,
    " in each repository",
  );
  const env = envOf(s, d);
  const all = { ...d, env, ticketSystem: s.ticketSystem ?? HOSTED };
  let ready: Awaited<ReturnType<typeof readyOn>>;
  try {
    ready = await readyOn(all, readConfig(env) as Config, s.ready!);
  } catch (error) {
    readFailed(d, state, error);
    return;
  }
  state.failuresInARow = 0;
  if (d.now() - state.lastHeartbeat >= HOUR) {
    const count = ready.repositories.length;
    d.log(
      `heartbeat: ${count} ${count === 1 ? "repository" : "repositories"} with a ticket in Ready`,
    );
    state.lastHeartbeat = d.now();
  }
  const lines = (state.lines ??= new Map());
  for (const repository of ready.repositories) {
    const log = (line: string) => {
      lines.set(repository, line);
      d.log(`${repository}: ${line}`);
    };
    const mine: State = { failuresInARow: 0, lastHeartbeat: d.now() };
    const each = { ...all, repository, defaultBranch: undefined, log };
    try {
      const left = await leftBy(organization, repository, d, ready.file);
      if (left === null) await tick(each, mine);
      else if (lines.get(repository) !== left) log(left);
    } catch (error) {
      readFailed(each, mine, error);
    }
  }
}

/** `lunamill poller --once --preset FILE`: one pass for the organization
 * whose preset the file at `path` is, in a workflow of the repository that
 * holds it, which GITHUB_REPOSITORY names. */
export async function oncePreset(
  path: string,
  d: Omit<Deps, "repository">,
  read: (path: string) => string = (p) => readFileSync(p, "utf8"),
): Promise<number> {
  const repository = d.env.GITHUB_REPOSITORY;
  if (!repository) {
    d.log(
      `GITHUB_REPOSITORY is not set, so no owner's board can be read. Run this in a workflow of the repository that holds ${path}.`,
    );
    return 1;
  }
  let text: string;
  try {
    text = read(path);
  } catch (e) {
    d.log(`${path} could not be read: ${(e as Error).message}`);
    return 1;
  }
  let settings: OnceSettings;
  try {
    settings = await presetSettings(text, path, repository);
  } catch (e) {
    if (!(e instanceof SettingsError)) throw e;
    d.log(e.message);
    return 1;
  }
  return onceEach(settings, { ...d, repository }, path);
}

/** What marks a line as a warning in a workflow's run, which reads it only
 * at the start of the line. */
const WARNING = "::warning::";

/** A line as the poller prints it, after the time. */
export function stamped(line: string, at: Date): string {
  const mark = line.startsWith(WARNING) ? WARNING : "";
  return `${mark}${at.toISOString()} ${line.slice(mark.length)}`;
}

/** The parts of the dependencies that are the same however it runs. */
function liveDeps(): Omit<Deps, "repository"> {
  return {
    fetch,
    env: process.env,
    now: () => Date.now(),
    log: (line) => say.plain(stamped(line, new Date())),
    marker: startMarker,
  };
}

/** The hosted poller: it names what it serves, then makes a pass, waits,
 * and makes another, `passes` times, which is forever but in a test. */
export async function serve(
  d: Deps,
  wait: (ms: number) => Promise<unknown> = sleep,
  passes = Infinity,
): Promise<void> {
  const state: State = {
    failuresInARow: 0,
    lastHeartbeat: d.organization ? d.now() : 0,
  };
  d.log(`ready-poller started for ${d.organization ?? d.repository}`);
  for (let pass = 0; pass < passes; pass++) {
    try {
      await (d.organization ? hostedEach : hosted)(d, state);
    } catch (error) {
      d.log(`tick failed: ${String(error)}`);
    }
    if (pass + 1 < passes) await wait(nextDelay(state.failuresInARow));
  }
}

const TO_SERVE =
  "to an organization, such as acme, or to one repository, such as acme/billing.";

/** What the hosted poller serves, from LUNAMILL_SERVES, or why it can't
 * start. */
export async function served(
  d: Omit<Deps, "repository">,
): Promise<{ repository: string; organization?: string } | { fault: string }> {
  const name = d.env.LUNAMILL_SERVES?.trim();
  if (!name) {
    const old = d.env.LUNAMILL_REPOSITORY?.trim();
    return {
      fault: old
        ? `LUNAMILL_REPOSITORY is now LUNAMILL_SERVES. Set LUNAMILL_SERVES=${old} in its place.`
        : `LUNAMILL_SERVES is not set. Set it ${TO_SERVE}`,
    };
  }
  if (name.includes("/")) return { repository: name };
  const fault = await accountFault(name, d);
  if (fault) return { fault };
  const { CONFIG } = await import("./preset.mts");
  return { repository: `${name}/${CONFIG}`, organization: name };
}

async function main(): Promise<number> {
  const live = liveDeps();
  const serves = await served(live);
  if ("fault" in serves) {
    say.plainError(`ready-poller not started: ${serves.fault}`);
    return 1;
  }
  const d = { ...live, ...serves };
  process.on("unhandledRejection", (error) =>
    d.log(`unhandled: ${String(error)}`),
  );
  await serve(d);
  return 0;
}

/** `lunamill poller`, `lunamill poller --once`, and `lunamill poller --once
 * --preset FILE`. The settings are loaded only for `--once` alone, since
 * the hosted poller has no checkout and an organization's has no settings
 * but its preset. */
export async function run(argv: string[] = []): Promise<number> {
  const at = argv.indexOf("--preset");
  if (at >= 0) {
    const file = argv[at + 1];
    if (!file || !argv.includes("--once")) {
      say.plainError("Usage: lunamill poller --once --preset FILE");
      process.exit(2);
    }
    process.exit(await oncePreset(file, liveDeps()));
  }
  if (argv.includes("--once")) {
    const s = await loadSettings();
    process.exit(
      await once(onceSettings(s), { ...liveDeps(), repository: s.repository }),
    );
  }
  process.exit(await main());
}

// Every module of a single file has the address of the file itself, so
// there this would start the poller whenever anything loads this module.
if (
  !isSingleFile() &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await run();
}
