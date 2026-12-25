// What a session did, sent once: each request, each stretch of working
// time, each skill and agent run, and each window of what it worked on.
// A command that closes a window sends, and so do `lunamill session-end`
// and the sweep, which close the window a session left open. An event is
// sent until the app has taken it, only from the moment `sendingFrom` gives
// for the session, and only while the config of the session's repository
// lets it.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { Stage } from "@lunamill-ai/telemetry";
import { stretchesIn } from "../lib/active-time.mts";
import {
  isSingleFile,
  packageRoot,
  packageVersion,
} from "../lib/package-root.mts";
import {
  clockPath,
  costStart,
  readClockAt,
  writeClockAt,
  type Clock,
} from "../lib/clock.mts";
import { requestPrice, type Tokens } from "../lib/pricing.mts";
import {
  agentsPath,
  closedAt,
  readAgents,
  readAgentsAt,
  writeAgents,
  writeAgentsAt,
  type WorkAgents,
} from "../lib/work-agents.mts";
import {
  agentRunOf,
  opener,
  runsIn,
  type Plugin,
  type Run,
  type Where,
} from "../lib/runs.mts";
import {
  projectsDir,
  readSession,
  requestsOf,
  sessionTranscripts,
  type TranscriptFile,
} from "../lib/usage.mts";
import {
  emit,
  loadTelemetry,
  notRecorded,
  type EmitDeps,
  type Emitted,
} from "./emit.mts";
import { recording } from "./record.mts";
import {
  ensureRecord,
  found,
  later,
  listRecords,
  readRecord,
  removeRecord,
  sameFolder,
  sendingFrom,
  touch,
  withLock,
  writeRecord,
  type SessionRecord,
} from "./sessions.mts";
import {
  checkoutSays,
  maySend,
  repositorySays,
  spoolDir,
  stagesOnly,
  type Says,
} from "./settings.mts";
import { Spool } from "./spool.mts";

type Env = Record<string, string | undefined>;
export type Ids = Awaited<ReturnType<typeof loadTelemetry>>;

/** A stretch of time a session worked on one ticket, pull request, and
 * stage. */
export type Window = {
  start: string;
  end: string;
  ticket: string | null;
  pr: number | null;
  stage: Stage | null;
  /** The repository it is sent under; the session record's when left out. */
  repo?: string | null;
  /** The agent that worked it, by its run, when it is an agent's own. */
  agent?: string;
  /** There when it is not sent: the repository it would be sent under had
   * telemetry off, or config that could not be read, as it closed. */
  quiet?: true;
};

const HOUR = 60 * 60_000;
const DAYS_30 = 30 * 24 * HOUR;

const PACKAGE = packageRoot();

const namesIn = (dir: string, pick: (name: string) => string | null) => {
  try {
    return readdirSync(dir)
      .map(pick)
      .filter((n): n is string => n !== null);
  } catch {
    return [];
  }
};

/** The agents a `.claude/agents/` folder defines, by the name in each
 * file's frontmatter, or its file's name. */
function agentsIn(dir: string): string[] {
  return namesIn(dir, (file) => {
    if (!file.endsWith(".md")) return null;
    try {
      const head = readFileSync(join(dir, file), "utf8").slice(0, 2000);
      const m = /^---[\s\S]*?^name:\s*["']?([^"'\n]+?)["']?\s*$/m.exec(head);
      return m ? m[1]! : file.slice(0, -3);
    } catch {
      return file.slice(0, -3);
    }
  });
}

const readJson = (path: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
};

const OFFICIAL = "anthropics/claude-plugins-official";

/** The plugins the coding agent installed from a marketplace whose names
 * may be sent: Anthropic's official one, or one the repository's own
 * settings add. */
export function allowedPlugins(root: string, env: Env): Plugin[] {
  const config =
    env.CLAUDE_CONFIG_DIR ?? join(env.HOME ?? homedir(), ".claude");
  const known = (readJson(join(config, "plugins/known_marketplaces.json")) ??
    {}) as Record<string, { source?: { repo?: unknown } }>;
  const settings = (readJson(join(root, ".claude/settings.json")) ?? {}) as {
    extraKnownMarketplaces?: Record<string, unknown>;
  };
  const allowed = new Set([
    ...Object.entries(known)
      .filter(([, m]) => m?.source?.repo === OFFICIAL)
      .map(([name]) => name),
    ...Object.keys(settings.extraKnownMarketplaces ?? {}),
  ]);
  const installed = (readJson(join(config, "plugins/installed_plugins.json")) ??
    {}) as { plugins?: Record<string, unknown> };
  const plugins: Plugin[] = [];
  for (const [key, value] of Object.entries(installed.plugins ?? {})) {
    const at = key.lastIndexOf("@");
    if (at <= 0) continue;
    const [plugin, marketplace] = [key.slice(0, at), key.slice(at + 1)];
    if (!allowed.has(marketplace)) continue;
    for (const entry of Array.isArray(value) ? value : [value]) {
      const path = (entry as { installPath?: unknown })?.installPath;
      if (typeof path === "string")
        plugins.push({ plugin, marketplace, installPath: path });
    }
  }
  return plugins;
}

/** What a send needs to tell where each run came from. */
export function whereFor(root: string, env: Env): Omit<Where, "final"> {
  return {
    repo: root,
    lunamillSkills: new Set(
      namesIn(join(PACKAGE, "skills"), (n) =>
        existsSync(join(PACKAGE, "skills", n, "SKILL.md")) ? n : null,
      ),
    ),
    lunamillAgents: new Set(
      namesIn(join(PACKAGE, "agents"), (n) =>
        n.endsWith(".md") ? n.slice(0, -3) : null,
      ),
    ),
    repoAgents: new Set(agentsIn(join(root, ".claude/agents"))),
    plugins: allowedPlugins(root, env),
  };
}

/** The `session.work` a closed window sends, cut to start no earlier than
 * `from`, or null for one that ends at or before its start. A window with a
 * pull request names no ticket. */
export function workEvent(
  w: Window,
  o: { session: string; from: string; repo: string | null; ids: Ids },
): Emitted<"session.work"> | null {
  const start = later(w.start, o.from);
  if (Date.parse(w.end) <= Date.parse(start)) return null;
  const session =
    w.agent === undefined
      ? o.session
      : o.ids.agentSessionId(o.session, w.agent);
  return {
    id: o.ids.workId(session, start),
    at: new Date(w.end).toISOString(),
    type: "session.work",
    repo: w.repo ?? o.repo,
    session,
    ticket: w.pr === null ? w.ticket : null,
    pr: w.pr,
    stage: w.stage,
    data: { start: new Date(start).toISOString() },
  };
}

/** The events a session's transcripts give, from `from` on: each
 * request, each stretch of working time, and each run's start and ends.
 * Unless `final`, a transcript's newest request waits for an entry after
 * it, and a skill no rule has ended sends no end. */
export function sessionEvents(
  files: TranscriptFile[],
  o: {
    session: string;
    repo: string | null;
    from: string;
    /** Since when a skill or agent may be named, or null for never; `from`
     * when left out. A run from before is not sent, and a request is sent
     * with no agent. */
    names?: string | null;
    final: boolean;
    where: Omit<Where, "final">;
    ids: Ids;
    /** The runs of the agents that work for a ticket of their own, each sent
     * as a session of its own. */
    tied?: ReadonlySet<string>;
    /** Why the runs could not be read, kept for `telemetry status`. */
    failed?: (error: unknown) => void;
  },
): Emitted[] {
  const from = Date.parse(o.from);
  const names =
    o.names === null ? Infinity : Math.max(from, Date.parse(o.names ?? o.from));
  const place = {
    repo: o.repo,
    session: o.session,
    ticket: null,
    pr: null,
    stage: null,
  };
  const sessionOf = (agent: string | null | undefined) =>
    agent != null && o.tied?.has(agent)
      ? o.ids.agentSessionId(o.session, agent)
      : o.session;
  const events: Emitted[] = [];
  for (const r of requestsOf(files)) {
    if (Date.parse(r.at) < from || !(o.final || r.followed)) continue;
    const usd = requestUsd(r.model, r.tokens);
    events.push({
      ...place,
      session: sessionOf(r.agent),
      id: o.ids.requestId(r.ids),
      at: r.at,
      type: "session.request",
      data: {
        model: r.model,
        ...r.tokens,
        ...(usd === null ? {} : { usd }),
        agent: Date.parse(r.at) < names ? null : r.agent,
      },
    });
  }
  const texts = new Map<string, string[]>();
  for (const f of files) {
    const session = sessionOf(agentRunOf(f));
    texts.set(session, [...(texts.get(session) ?? []), f.text]);
  }
  for (const [session, own] of texts)
    for (const [a, b] of stretchesIn(own)) {
      if (b < from) continue;
      const start = new Date(Math.max(a, from)).toISOString();
      const at = new Date(b).toISOString();
      if (b <= Date.parse(start)) continue;
      events.push({
        ...place,
        session,
        id: o.ids.workingId(session, start, at),
        at,
        type: "session.working",
        data: { start },
      });
    }
  try {
    for (const run of runsIn(files, { ...o.where, final: o.final })) {
      if (Date.parse(run.at) < names) continue;
      events.push(
        ...runEventsOf(
          run,
          {
            ...place,
            session: sessionOf(run.kind === "agent" ? run.run : run.readFrom),
          },
          o.ids,
        ),
      );
    }
  } catch (error) {
    o.failed?.(error);
  }
  return events;
}

/** A run's start, and each of its ends. */
export function runEventsOf(
  run: Run,
  place: Pick<Emitted, "repo" | "session" | "ticket" | "pr" | "stage">,
  ids: Ids,
): Emitted[] {
  return [
    {
      ...place,
      id: ids.runStartedId(run.run),
      at: run.at,
      type: "run.started",
      data: {
        run: run.run,
        kind: run.kind,
        ...(run.name === undefined ? {} : { name: run.name }),
        source: run.source,
        parent: run.parent,
      },
    },
    ...run.ends.map((end): Emitted => ({
      ...place,
      id: ids.runEndedId(run.run, end.at),
      at: end.at,
      type: "run.ended",
      data: { run: run.run, ended: end.ended },
    })),
  ];
}

export function requestUsd(model: string, tokens: Tokens): number | null {
  const price = requestPrice(model, tokens);
  return price === null ? null : Math.round(price * 1e6) / 1e6;
}

/** The session's transcripts, from where its record says they are. */
export function filesOf(
  record: Pick<SessionRecord, "session" | "transcript">,
  env: Env,
  read?: (path: string) => string,
): TranscriptFile[] | null {
  if (record.transcript && existsSync(record.transcript))
    return readSession(
      dirname(dirname(record.transcript)),
      basename(record.transcript, ".jsonl"),
      read,
    );
  return readSession(projectsDir(env), record.session, read);
}

export type SendDeps = Partial<EmitDeps> & {
  read?: (path: string) => string;
  /** Stands in for `runsReading()`, as another Lunamill's. */
  reading?: string;
};

/** How this Lunamill reads a session's runs: its version as a single file,
 * whose code changes only with it, and from a checkout, whose version is
 * always the same, a hash of the module that reads them. The version when
 * that cannot be read. */
export function readingOf(o: {
  singleFile: boolean;
  version: () => string;
  read: () => string;
}): string {
  if (o.singleFile) return o.version();
  try {
    return createHash("sha256").update(o.read()).digest("hex").slice(0, 16);
  } catch {
    return o.version();
  }
}

let reading: string | undefined;

/** This Lunamill's reading of runs, worked out once for the process. */
export function runsReading(): string {
  return (reading ??= readingOf({
    singleFile: isSingleFile(),
    version: packageVersion,
    read: () =>
      readFileSync(new URL("../lib/runs.mts", import.meta.url), "utf8"),
  }));
}

/** Names the sessions its agents are sent as in the session's record, so
 * what the app takes of theirs is marked taken there. */
function keepAgentSessions(
  record: SessionRecord,
  tied: string[],
  env: Env,
  ids: Ids,
): void {
  if (tied.length === 0) return;
  const kept = readRecord(env, record.session);
  if (!kept) return;
  const all = new Set(kept.agentSessions);
  const before = all.size;
  for (const run of tied) all.add(ids.agentSessionId(record.session, run));
  if (all.size > before) writeRecord(env, { ...kept, agentSessions: [...all] });
}

/** Closes the windows at `end` of the agents that work for a ticket, each
 * where its transcript has an entry in it, and returns them. The caller
 * holds the session's lock. */
export function closeAgents(
  store: { read: () => WorkAgents; write: (agents: WorkAgents) => void },
  files: TranscriptFile[] | null,
  end: string,
): Window[] {
  const agents = store.read();
  if (!files || Object.keys(agents).length === 0) return [];
  const byRun = new Map(files.map((f) => [agentRunOf(f), f.text]));
  const { agents: after, closed } = closedAt(agents, end, (run, from, to) =>
    timesIn(byRun.get(run) ?? "").some(
      (t) => t > Date.parse(from) && t <= Date.parse(to),
    ),
  );
  if (closed.length === 0) return [];
  store.write(after);
  return closed.map((run) => ({
    start: agents[run]!.from,
    end,
    ticket: agents[run]!.ticket,
    pr: null,
    stage: "refine",
    agent: run,
  }));
}

/** Sends what the session's transcripts hold and the app has not taken,
 * with the windows just closed. Quiet with telemetry off, on this machine or
 * in the config of the session's repository, or when the session may not be
 * sent, before it reads anything. Returns the `id` of each event it put in
 * the queue. */
export async function sendSession(
  record: SessionRecord,
  o: { env: Env; windows: Window[]; final: boolean },
  deps: SendDeps = {},
): Promise<string[]> {
  if (!recording(o.env)) return [];
  const from = sendingFrom(o.env, record);
  if (from === null) return [];
  const says = deps.says ?? (await repositorySays(o.env, record.root));
  if (!maySend(says)) return [];
  const ids = await (deps.load ?? loadTelemetry)();
  const files = filesOf(record, o.env, deps.read);
  const tied = Object.keys(
    readAgentsAt(agentsPath(record.clock, record.session)),
  );
  keepAgentSessions(record, tied, o.env, ids);
  const events: Emitted[] = files
    ? sessionEvents(files, {
        session: record.session,
        repo: record.repo,
        from,
        // Left out here and not in `emit` alone: a session counts as sent
        // only once every event made for it has been taken.
        names: record.stages || stagesOnly(says) ? null : record.namesFrom,
        final: o.final,
        where: whereFor(record.root, o.env),
        ids,
        tied: new Set(tied),
        failed: (error) => notRecorded(error, o.env),
      })
    : [];
  for (const w of o.windows) {
    if (w.quiet) continue;
    const e = workEvent(w, { ...record, from, ids });
    if (e) events.push(e);
  }
  const taken = new Set(record.taken);
  for (const q of new Spool(spoolDir(o.env)).list()) taken.add(q.event.id);
  const fresh = events.filter((e) => !taken.has(e.id!));
  if (fresh.length > 0) await emit(fresh, { env: o.env, ...deps, says });
  return fresh.map((e) => e.id!);
}

/** The newest time any of the session's transcripts was written, or null
 * when they are gone. */
function newestWrite(record: SessionRecord, env: Env): number | null {
  const files = filesOf(record, env, () => "");
  if (!files) return null;
  let newest = -Infinity;
  for (const f of files)
    try {
      newest = Math.max(newest, statSync(f.path).mtimeMs);
    } catch {
      continue;
    }
  return Number.isFinite(newest) ? newest : null;
}

/** The time of each entry in a transcript that has one. */
const timesIn = (text: string): number[] =>
  text.split("\n").flatMap((line) => {
    const t = Date.parse(/"timestamp":"([^"]+)"/.exec(line)?.[1] ?? "");
    return Number.isNaN(t) ? [] : [t];
  });

/** The time of the newest entry in the transcripts. */
function lastEntry(files: TranscriptFile[]): string | null {
  let last = -Infinity;
  for (const f of files)
    for (const t of timesIn(f.text)) if (t > last) last = t;
  return Number.isFinite(last) ? new Date(last).toISOString() : null;
}

/** Closes the window the session left open, at its last entry, and sends
 * everything it holds, each transcript's newest request and the end of
 * each skill still open included. Holds the session's lock while it
 * closes. With telemetry off, on this machine or in the config of the
 * session's repository, or when the session may not be sent, it reads
 * nothing and leaves the clock. */
export async function endSession(
  record: SessionRecord,
  env: Env,
  deps: SendDeps & { waitMs?: number } = {},
): Promise<void> {
  if (!recording(env) || sendingFrom(env, record) === null) return;
  const says = deps.says ?? (await repositorySays(env, record.root));
  if (!maySend(says)) return;
  const files = filesOf(record, env, deps.read);
  const last = files ? lastEntry(files) : null;
  const windows: Window[] = [];
  const locked = await withLock(
    env,
    record.session,
    () => {
      const clock = readClockAt(record.clock);
      if (!clock || !last || Date.parse(clock.start) >= Date.parse(last))
        return;
      windows.push({
        start: clock.start,
        end: last,
        ticket: clock.issue,
        pr: clock.pr ?? null,
        stage: (clock.stage as Stage | null | undefined) ?? null,
        ...(clock.pr != null && clock.prRepo ? { repo: clock.prRepo } : {}),
        ...(clock.pr != null && clock.prQuiet ? { quiet: true } : {}),
      });
      writeClockAt(record.clock, {
        ...clock,
        start: last,
        costFrom: costStart(clock),
      } satisfies Clock);
      const agents = agentsPath(record.clock, record.session);
      windows.push(
        ...closeAgents(
          {
            read: () => readAgentsAt(agents),
            write: (after) => writeAgentsAt(agents, after),
          },
          files,
          last,
        ),
      );
    },
    { waitMs: deps.waitMs ?? 0 },
  );
  if (locked === null) return;
  const sent = await sendSession(
    record,
    { env, windows, final: true },
    { ...deps, says },
  );
  // Once the app has taken all of it, the sweep leaves it alone until its
  // transcripts are written again, or runs are read differently.
  const after = readRecord(env, record.session);
  if (after && sent.every((id) => after.taken.includes(id))) {
    const sweptAt = newestWrite(after, env);
    const read = deps.reading ?? runsReading();
    const kept = after.sweptAt === sweptAt ? (after.sweptWith ?? []) : [];
    writeRecord(env, {
      ...after,
      sweptAt,
      sweptWith: kept.includes(read) ? kept : [...kept, read],
    });
  }
}

/** Before a send of its own, sends for every other session on the machine
 * whose transcripts have been quiet for an hour, and forgets those whose
 * transcripts are gone or older than 30 days. One that may not be sent, was
 * last written before the moment it sends from, or whose repository has
 * telemetry off or config that can't be read, is passed over. A
 * session it has swept since it was last written is left alone, unless
 * `reread` is set and this Lunamill reads runs in a way that has not swept
 * it: only `lunamill session-end` sets it, since it runs in the background.
 * Never throws, prints nothing. */
export async function sweep(
  env: Env,
  except: string | null,
  deps: SendDeps & { now?: () => number; reread?: boolean } = {},
): Promise<void> {
  if (!recording(env)) return;
  const now = (deps.now ?? Date.now)();
  let records: SessionRecord[];
  try {
    records = listRecords(env);
  } catch {
    return;
  }
  const said = new Map<string, Says>();
  for (const record of records) {
    if (record.session === except) continue;
    try {
      const newest = newestWrite(record, env);
      if (newest === null || now - newest > DAYS_30) {
        removeRecord(env, record.session);
        continue;
      }
      const from = sendingFrom(env, record);
      if (from === null || newest < Date.parse(from)) continue;
      if (now - newest <= HOUR) continue;
      if (
        record.sweptAt === newest &&
        (!deps.reread ||
          record.sweptWith?.includes(deps.reading ?? runsReading()))
      )
        continue;
      const says =
        said.get(record.root) ?? (await repositorySays(env, record.root));
      said.set(record.root, says);
      const marked = found(env, record, says, {
        now: new Date(now).toISOString(),
        lifts: false,
      });
      await endSession(marked, env, { ...deps, says });
    } catch {
      continue;
    }
  }
}

/** What a command does with the session it runs in: its record, its lock,
 * and the send. */
export type Sessions = {
  /** When Lunamill first saw the session, making its record now, with now
   * as first seen, when it has none, and touching it. */
  firstSeen: (session: string, repo: string | null) => string;
  /** Whether a window sent under the repository the command runs in is kept
   * back: its telemetry is off, or its config can't be read. */
  quietHere: () => Promise<boolean>;
  /** Runs `fn` holding the session's lock, waiting for another closer. */
  locked: (session: string, fn: () => void) => Promise<void>;
  /** Sweeps the machine's other sessions, then touches this one and sends
   * its events with the windows just closed. Never throws. */
  send: (
    session: string,
    repo: string | null,
    windows: Window[],
  ) => Promise<void>;
  /** Which ticket each of the session's agents works for. */
  agents: {
    read: (session: string) => WorkAgents;
    write: (session: string, agents: WorkAgents) => void;
  };
  /** Closes the windows at `end` of the agents that work for a ticket, as
   * `closeAgents` does. None with telemetry off, which reads no
   * transcript. The caller holds the session's lock. */
  closeAgents: (session: string, end: string) => Window[];
  /** The start of the skill that started a stage, as `opener` reads it from
   * the session's transcripts, or null, also when they cannot be read. */
  opener: (session: string, since: string) => string | null;
};

/** The repository's main checkout, which a worktree's git common
 * directory belongs to. */
export function mainCheckout(cwd: string = process.cwd()): string {
  try {
    const common = execFileSync(
      "git",
      ["rev-parse", "--path-format=absolute", "--git-common-dir"],
      { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    return basename(common) === ".git" ? dirname(common) : common;
  } catch {
    return cwd;
  }
}

/** A fresh record for a session seen now in this checkout. */
export function freshRecord(
  session: string,
  o: { env: Env; repo: string | null; now: string; transcript?: string | null },
): SessionRecord {
  return {
    session,
    transcript:
      o.transcript ??
      sessionTranscripts(projectsDir(o.env), session)?.[0] ??
      null,
    root: mainCheckout(),
    repo: o.repo,
    clock: resolve(clockPath(session)),
    firstSeen: o.now,
    taken: [],
  };
}

/** What the config of the session's repository says, read by one of the
 * session's own commands, run at `cwd`, and the session's record once that is
 * noted there. The checkout at `cwd` answers when it is one of that
 * repository's, a worktree with a lock of its own included, and otherwise
 * the repository's main checkout does. */
export async function findSession(
  env: Env,
  record: SessionRecord,
  o: { now: string; cwd?: string },
): Promise<{ record: SessionRecord; says: Says }> {
  const says = await (sameFolder(mainCheckout(o.cwd), record.root)
    ? checkoutSays(env, o.cwd)
    : repositorySays(env, record.root));
  return {
    record: found(env, record, says, { now: o.now, lifts: true }),
    says,
  };
}

/** The sessions of this machine, as a command sees them. */
export function machineSessions(env: Env): Sessions {
  const touched = (
    session: string,
    repo: string | null,
    now = new Date().toISOString(),
  ) =>
    touch(
      env,
      ensureRecord(env, freshRecord(session, { env, repo, now })),
      now,
    );
  return {
    firstSeen: (session, repo) => touched(session, repo).firstSeen,
    quietHere: async () => !maySend(await checkoutSays(env)),
    locked: async (session, fn) => {
      await withLock(env, session, fn, { waitMs: 5000 });
    },
    send: async (session, repo, windows) => {
      try {
        await sweep(env, session);
        const now = new Date().toISOString();
        const { record, says } = await findSession(
          env,
          touched(session, repo, now),
          { now },
        );
        await sendSession(record, { env, windows, final: false }, { says });
      } catch (error) {
        notRecorded(error, env);
      }
    },
    agents: { read: readAgents, write: writeAgents },
    closeAgents: (session, end) => {
      if (!recording(env)) return [];
      try {
        return closeAgents(
          {
            read: () => readAgents(session),
            write: (after) => writeAgents(session, after),
          },
          readSession(projectsDir(env), session),
          end,
        );
      } catch (error) {
        notRecorded(error, env);
        return [];
      }
    },
    opener: (session, since) => {
      try {
        const files = readSession(projectsDir(env), session);
        return files && opener(files, whereFor(mainCheckout(), env), since);
      } catch {
        return null;
      }
    },
  };
}
