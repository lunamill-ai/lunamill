// What a cloud run records, sent from Publish: the session job has no
// network and never holds the key, so Publish sends for it, from what its
// job read of the session's transcripts, as it posts the cost note. With no
// LUNAMILL_TELEMETRY_TOKEN in Publish's environment, or telemetry off in the
// config of the default branch, which its job runs in, it sends nothing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Outcome } from "@lunamill-ai/telemetry";
import type { CodeHost } from "../code-host/types.mts";
import type { RunFile } from "../handoff/index.mts";
import type { EmitDeps, Emitted } from "./emit.mts";
import { emit, loadTelemetry, notRecorded } from "./emit.mts";
import { pullEvents, readPull } from "./pulls.mts";
import type { Tokens } from "../lib/pricing.mts";
import type { Run } from "../lib/runs.mts";
import { recordingHere } from "./record.mts";
import { runEventsOf, workEvent, type Ids } from "./session-send.mts";
import { spoolDir } from "./settings.mts";
import { Spool } from "./spool.mts";

type Env = Record<string, string | undefined>;

type Cost = { session?: unknown; ms?: unknown };

/** What the Session job read of its session, in `out/usage.json`. */
export type CloudUsage = {
  session: string;
  /** When the Session job started the agent, and when it ended. */
  started: string;
  ended: string;
  requests: ({
    id: string;
    at: string;
    agent: string | null;
    model: string;
    usd?: number;
  } & Tokens)[];
  runs: Run[];
  /** Claude Code's own totals for the run, by model: empty when the
   * session left no last word. */
  claude: {
    model: string;
    input: number;
    cacheWrite: number;
    cacheRead: number;
    output: number;
    usd?: number;
  }[];
};

/** The folder of a run whose send failed, which the workflow keeps as
 * `lunamill-unsent-KIND`. */
export const UNSENT = "unsent";
export const UNSENT_KINDS: RunFile["kind"][] = [
  "build",
  "answer",
  "conflict",
  "dependency",
  "review",
];

const tokens = (n: number) => n.toLocaleString("en-US");

/** The events a finished run records, and what to print of them: each
 * request, its working time, its one window, each skill's and agent's
 * run, its end, and that the pull request it opened builds the run's
 * ticket. Its states are read from the code host after, by `sendPull`. */
export function runEvents(
  run: Pick<RunFile, "kind" | "repository" | "ticket">,
  left: { cost: Cost | null; usage: CloudUsage | null },
  o: { pull: number | null; opened: boolean; outcome: Outcome },
  ids: Ids,
): { events: Emitted[]; notes: string[] } {
  const { cost, usage } = left;
  const session =
    usage?.session ??
    (typeof cost?.session === "string" && cost.session ? cost.session : null);
  // Work on a pull request reaches a ticket through its pr.ticket alone.
  const window = {
    repo: run.repository,
    session,
    ticket: o.pull === null ? run.ticket : null,
    pr: o.pull,
    stage: run.kind,
  };
  const unplaced = { ...window, ticket: null, pr: null, stage: null };
  const events: Emitted[] = [];
  const notes: string[] = [];
  if (usage && usage.requests.length > 0) {
    let counted = 0;
    for (const { id, at, agent, model, usd, ...t } of usage.requests) {
      counted +=
        t.input + t.output + t.cacheRead + t.cacheWrite5m + t.cacheWrite1h;
      events.push({
        ...unplaced,
        id,
        at,
        type: "session.request",
        data: { model, ...t, ...(usd === undefined ? {} : { usd }), agent },
      });
    }
    const claude = usage.claude.reduce(
      (sum, m) => sum + m.input + m.output + m.cacheRead + m.cacheWrite,
      0,
    );
    if (usage.claude.length > 0 && claude !== counted)
      notes.push(
        `? This run's transcripts and Claude Code's own totals differ: ${tokens(counted)} tokens against ${tokens(claude)}. Its usage on app.lunamill.ai may be wrong.`,
      );
  } else if (usage && usage.claude.length > 0) {
    for (const m of usage.claude)
      events.push({
        type: "session.usage",
        ...window,
        data: {
          model: m.model,
          input: m.input,
          cacheWrite5m: m.cacheWrite,
          cacheWrite1h: 0,
          cacheRead: m.cacheRead,
          output: m.output,
          ...(typeof m.usd === "number" ? { usd: m.usd } : {}),
        },
      });
    notes.push(
      "? This run's transcripts could not be read: its usage is sent as one total for each model.",
    );
  }
  if (usage && Date.parse(usage.ended) > Date.parse(usage.started)) {
    // A cloud session never waits on a person, and ends rather than wait
    // on checks or a review, so its whole run is working time.
    events.push({
      ...unplaced,
      id: ids.workingId(usage.session, usage.started, usage.ended),
      at: usage.ended,
      type: "session.working",
      data: { start: usage.started },
    });
    const work = workEvent(
      {
        start: usage.started,
        end: usage.ended,
        ticket: run.ticket,
        pr: o.pull,
        stage: run.kind,
      },
      {
        session: usage.session,
        from: usage.started,
        repo: run.repository,
        ids,
      },
    );
    if (work) events.push(work);
  }
  for (const r of usage?.runs ?? [])
    events.push(...runEventsOf(r, unplaced, ids));
  if (o.opened && o.pull !== null)
    events.push({ type: "pr.ticket", ...window, ticket: run.ticket, data: {} });
  events.push({
    type: "stage.ended",
    ...window,
    data: {
      outcome: o.outcome,
      ...(typeof cost?.ms === "number" ? { ms: cost.ms } : {}),
    },
  });
  return { events, notes };
}

function readJson<T>(file: string): T | null {
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as T)
    : null;
}

/** Records and sends the run's events, and returns each line to print of
 * them: what the transcripts did not give, and why they were not sent.
 * The events of a send that failed are kept in the run's `unsent` folder,
 * as they were made. Never throws. */
export async function recordRun(
  dir: string,
  run: Pick<RunFile, "kind" | "repository" | "ticket">,
  o: { pull: number | null; opened: boolean; outcome: Outcome },
  env: Env = process.env,
  deps: Partial<EmitDeps> = {},
): Promise<string[]> {
  const notSent = (reason: string) => `Usage not sent: ${reason}.`;
  try {
    if (!(await recordingHere(env, deps))) return [];
    const { events, notes } = runEvents(
      run,
      {
        cost: readJson<Cost>(join(dir, "out/cost.json")),
        usage: readJson<CloudUsage>(join(dir, "out/usage.json")),
      },
      o,
      await (deps.load ?? loadTelemetry)(),
    );
    const sent = await emit(events, { env, ...deps });
    if (sent?.state !== "failed") return notes;
    // What waits in the queue is each event as `emit` passed it.
    const kept = new Spool(spoolDir(env)).list().map((q) => q.event);
    if (kept.length > 0) {
      mkdirSync(join(dir, UNSENT), { recursive: true });
      writeFileSync(join(dir, UNSENT, "events.json"), JSON.stringify(kept));
    }
    return [...notes, notSent(sent.reason)];
  } catch (error) {
    const reason = notRecorded(error, env);
    return reason ? [notSent(reason)] : [];
  }
}

/** Reads the run's pull request as the code host records it, and sends
 * its states and CI runs in a send of their own. Returns why they were not
 * sent, or null. Never throws. */
export async function sendPull(
  host: CodeHost,
  repo: string,
  n: number,
  env: Env = process.env,
  deps: Partial<EmitDeps> = {},
): Promise<string | null> {
  try {
    if (!(await recordingHere(env, deps))) return null;
    const ids = await (deps.load ?? loadTelemetry)();
    const events = pullEvents(await readPull(host, n), { repo, ids });
    const sent = await emit(events, { env, ...deps });
    return sent?.state === "failed" ? sent.reason : null;
  } catch (error) {
    return notRecorded(error, env);
  }
}
