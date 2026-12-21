// What a Claude Code session spent, read from its transcripts under
// ~/.claude/projects/. Each assistant entry records the model and the
// request's token counts. The format is internal to Claude Code, not a
// documented contract, so a read that finds no usage says so rather than
// reporting $0. Node built-ins only: the hooks run it before npm ci.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import {
  requestPrice,
  subscriptionDollars,
  totalTokens,
  type Tokens,
} from "./pricing.mts";

export type Spend = {
  /** The priced requests' list price, in dollars. */
  dollars: number;
  /** Requests on a model with a list price. */
  priced: number;
  /** Tokens on models with no list price, by model. */
  unpriced: Map<string, number>;
};

/** A failed measure says, with `unreadable`, that the transcript holds
 * replies in a form this Lunamill does not know, written by Claude Code
 * `version`. */
export type Measured =
  | { ok: true; spend: Spend }
  | { ok: false; reason: string; unreadable?: { version: string | null } };

type RawUsage = {
  input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
  output_tokens?: number;
  cache_creation?: {
    ephemeral_5m_input_tokens?: number;
    ephemeral_1h_input_tokens?: number;
  };
};

type Entry = {
  type?: string;
  uuid?: string;
  timestamp?: string;
  requestId?: string;
  version?: string;
  message?: { id?: string; model?: string; usage?: RawUsage };
};

function tokensOf(u: RawUsage): Tokens {
  const split = u.cache_creation;
  const write5m = split?.ephemeral_5m_input_tokens;
  const write1h = split?.ephemeral_1h_input_tokens;
  // Without the split, a write is billed as the default 5-minute one.
  const unsplit =
    write5m === undefined && write1h === undefined
      ? (u.cache_creation_input_tokens ?? 0)
      : 0;
  return {
    input: u.input_tokens ?? 0,
    cacheWrite5m: (write5m ?? 0) + unsplit,
    cacheWrite1h: write1h ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    output: u.output_tokens ?? 0,
  };
}

/** What Claude Code writes beside an agent's transcript, as
 * `agent-ID.meta.json`. */
export type AgentMeta = {
  agentType?: string;
  isBuiltIn?: boolean;
  toolUseId?: string;
};

/** One transcript of a session: its own, or an agent's, with the agent's
 * ID from its file's name and its `.meta.json`, null when it has none. */
export type TranscriptFile = {
  path: string;
  text: string;
  agent: string | null;
  meta: AgentMeta | null;
};

/** One request to a model, as a send reports it. */
export type Request = {
  /** What its ID is made from: its request ID, or its message's, or its
   * entry's. */
  ids: { requestId?: string; message?: string; entry?: string };
  model: string;
  tokens: Tokens;
  /** Its last entry's time. */
  at: string;
  /** The call that started the agent that made it, or null. */
  agent: string | null;
  /** Whether an entry follows its last one in its transcript, so Claude
   * Code has finished writing it. */
  followed: boolean;
};

/** Entries that show a request is done: anything but another copy of a
 * request, written as the next step starts. */
const FOLLOWS = new Set(["user", "assistant", "system", "attachment"]);

/** Each request to a model in a session's transcripts, its agents'
 * included, once. A request written as several entries has the counts of
 * its last. One that two transcripts hold, as a forked agent's copies of
 * its parent's, belongs to the one whose entry for it is earliest. */
export function requestsOf(files: TranscriptFile[]): Request[] {
  type Seen = {
    first: number;
    last: Entry;
    lastLine: number;
    keyOf: Request["ids"];
  };
  const owners = new Map<string, { file: number; seen: Seen }>();
  const lastLines: number[] = [];
  const agentOf = (f: TranscriptFile) =>
    f.agent === null ? null : (f.meta?.toolUseId ?? `agent:${f.agent}`);
  files.forEach((f, index) => {
    const seen = new Map<string, Seen>();
    let lastLine = -1;
    f.text.split("\n").forEach((line, n) => {
      if (!line.trim()) return;
      let entry: Entry;
      try {
        entry = JSON.parse(line) as Entry;
      } catch {
        return;
      }
      const model = entry.message?.model;
      const usage = entry.message?.usage;
      const isRequest = entry.type === "assistant" && !!model && !!usage;
      if (FOLLOWS.has(entry.type ?? "")) lastLine = n;
      if (!isRequest) return;
      const ids: Request["ids"] = entry.requestId
        ? { requestId: entry.requestId }
        : entry.message?.id
          ? { message: entry.message.id }
          : { entry: entry.uuid ?? `${f.path}:${n}` };
      const key = JSON.stringify(ids);
      const at = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
      const was = seen.get(key);
      seen.set(key, {
        first: was ? Math.min(was.first, at) : at,
        last: entry,
        lastLine: n,
        keyOf: ids,
      });
    });
    lastLines[index] = lastLine;
    for (const [key, s] of seen) {
      const owner = owners.get(key);
      if (!owner || s.first < owner.seen.first)
        owners.set(key, { file: index, seen: s });
    }
  });
  const requests: Request[] = [];
  for (const { file, seen } of owners.values()) {
    const { last } = seen;
    const at = last.timestamp ? Date.parse(last.timestamp) : NaN;
    if (Number.isNaN(at)) continue;
    requests.push({
      ids: seen.keyOf,
      model: last.message!.model!,
      tokens: tokensOf(last.message!.usage!),
      at: new Date(at).toISOString(),
      agent: agentOf(files[file]!),
      followed: lastLines[file]! > seen.lastLine,
    });
  }
  return requests.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** "Claude Code 2.2.0's", or "Claude Code's" with no version. */
export const claudeCode = (version: string | null) =>
  version ? `Claude Code ${version}'s` : "Claude Code's";

/** The `version` of Claude Code a transcript's entries carry, the last
 * one written. */
export function versionIn(texts: string[]): string | null {
  let found: string | null = null;
  for (const text of texts)
    for (const line of text.split("\n")) {
      const m = /"version":"([^"]+)"/.exec(line);
      if (m) found = m[1]!;
    }
  return found;
}

/** Whether the transcripts hold `assistant` entries and no request in a
 * form this Lunamill reads. */
export function unreadable(texts: string[]): boolean {
  let assistant = false;
  for (const text of texts)
    for (const line of text.split("\n")) {
      if (!line.includes('"assistant"')) continue;
      let entry: Entry;
      try {
        entry = JSON.parse(line) as Entry;
      } catch {
        continue;
      }
      if (entry.type !== "assistant") continue;
      assistant = true;
      if (entry.message?.model && entry.message.usage) return false;
    }
  return assistant;
}

/** Each API request in JSONL transcripts, from `since` up to `until`
 * when either is given. Entries that repeat one API response's usage count
 * once, by request ID, in the window that holds the last of them. */
function requestsIn(
  texts: string[],
  since: string | null,
  until: string | null,
): Map<string, { model: string; tokens: Tokens }> {
  const from = since === null ? -Infinity : Date.parse(since);
  const to = until === null ? Infinity : Date.parse(until);
  const requests = new Map<
    string,
    { model: string; tokens: Tokens; at: number }
  >();
  let anonymous = 0;
  for (const text of texts) {
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      let entry: Entry;
      try {
        entry = JSON.parse(line) as Entry;
      } catch {
        continue;
      }
      const model = entry.message?.model;
      const usage = entry.message?.usage;
      if (entry.type !== "assistant" || !model || !usage) continue;
      const key =
        entry.requestId ?? entry.message?.id ?? `anonymous-${anonymous++}`;
      const at = entry.timestamp ? Date.parse(entry.timestamp) : NaN;
      // The last copy of a response carries its final output count.
      requests.set(key, { model, tokens: tokensOf(usage), at });
    }
  }
  const windowed = since !== null || until !== null;
  const kept = new Map<string, { model: string; tokens: Tokens }>();
  for (const [key, { model, tokens, at }] of requests)
    if (!windowed || (at >= from && at < to)) kept.set(key, { model, tokens });
  return kept;
}

/** One model's tokens over a session, with their list price, null for a
 * model with no price, and how many requests made them. */
export type ModelUsage = {
  model: string;
  tokens: Tokens;
  dollars: number | null;
  requests: number;
};

/** The usage in JSONL transcripts by model, from `since` up to `until`
 * when either is given, for telemetry. Each request is priced on its own,
 * so a long prompt's rate is applied where it belongs. */
export function usageByModel(
  texts: string[],
  since: string | null = null,
  until: string | null = null,
): ModelUsage[] {
  const byModel = new Map<string, ModelUsage>();
  for (const { model, tokens } of requestsIn(texts, since, until).values()) {
    if (totalTokens(tokens) === 0) continue;
    const row = byModel.get(model) ?? {
      model,
      tokens: {
        input: 0,
        cacheWrite5m: 0,
        cacheWrite1h: 0,
        cacheRead: 0,
        output: 0,
      },
      dollars: 0,
      requests: 0,
    };
    for (const k of Object.keys(tokens) as (keyof Tokens)[])
      row.tokens[k] += tokens[k];
    const price = requestPrice(model, tokens);
    row.dollars =
      price === null || row.dollars === null ? null : row.dollars + price;
    row.requests += 1;
    byModel.set(model, row);
  }
  return [...byModel.values()];
}

/** The usage in JSONL transcripts, from `since` up to `until` when either
 * is given. Entries that repeat one API response's usage count once, by
 * request ID, and entries with no tokens, such as Claude Code's
 * `<synthetic>` ones, are skipped rather than reported as unpriced. */
export function spendIn(
  texts: string[],
  since: string | null = null,
  until: string | null = null,
): Spend {
  return spendOf(requestsIn(texts, since, until).values());
}

/** What the requests cost. */
function spendOf(requests: Iterable<{ model: string; tokens: Tokens }>): Spend {
  const spend: Spend = { dollars: 0, priced: 0, unpriced: new Map() };
  for (const { model, tokens } of requests) {
    const price = requestPrice(model, tokens);
    if (price === null) {
      const total = totalTokens(tokens);
      if (total > 0)
        spend.unpriced.set(model, (spend.unpriced.get(model) ?? 0) + total);
    } else {
      spend.dollars += price;
      spend.priced += 1;
    }
  }
  return spend;
}

/** "$3.41" */
export const dollars = (amount: number) => `$${amount.toFixed(2)}`;

/** "$0.10 of the subscription ($3.41 at API list prices)" */
export const bothPrices = (listPrice: number) =>
  `${dollars(subscriptionDollars(listPrice))} of the subscription (${dollars(listPrice)} at API list prices)`;

/** ", plus 120,000 tokens on claude-fable-5-1 with no price" */
function unpricedClause(spend: Spend): string {
  if (spend.unpriced.size === 0) return "";
  const parts = [...spend.unpriced].map(
    ([model, tokens]) =>
      `${tokens.toLocaleString("en-US")} tokens on ${model} with no price`,
  );
  return `, plus ${parts.join(" and ")}`;
}

/** A cost note: its visible line, and its hidden marker, or null when the
 * cost could not be measured. */
export type CostNote = { text: string; marker: string | null };

/** The note as a comment's text. */
export const noteText = (note: CostNote): string =>
  note.marker ? `${note.text}\n\n${note.marker}` : note.text;

/** The cost note's visible line and hidden marker, or the line that says
 * why the cost could not be measured. With `total`, the session's total
 * already recorded on the ticket, the note holds the new total; without,
 * what it spent since its last note, as a pull request's note does. */
export function costNote(
  measured: Measured,
  /** Where the note is posted, as written in prose, such as `#12`. */
  on: string,
  session: string,
  total?: number,
): CostNote {
  const failed = (reason: string): CostNote => ({
    text: `This session's cost could not be measured: ${reason}.`,
    marker: null,
  });
  if (!measured.ok) return failed(measured.reason);
  const { spend } = measured;
  if (total !== undefined) {
    if (spend.priced === 0 && spend.unpriced.size > 0)
      return failed(
        `no token in it is on a model with a list price${unpricedClause(spend).replace(/^, plus/, ":")}`,
      );
    const sum = Math.round((total + spend.dollars) * 100) / 100;
    return {
      text: `This session has used ${bothPrices(sum)} on ${on} so far${unpricedClause(spend)}.`,
      marker: `<!-- cost-total: ${sum.toFixed(2)} session=${session} -->`,
    };
  }
  if (spend.priced === 0)
    return failed(
      spend.unpriced.size === 0
        ? "its transcript records no usage since its last note"
        : `no token in it is on a model with a list price${unpricedClause(spend).replace(/^, plus/, ":")}`,
    );
  const amount = spend.dollars.toFixed(2);
  return {
    text: `This session used ${bothPrices(spend.dollars)} on ${on} since its last note${unpricedClause(spend)}.`,
    marker: `<!-- cost: ${amount} session=${session} -->`,
  };
}

/** Where Claude Code keeps its transcripts, for a process with `env`. */
export function projectsDir(env: Record<string, string | undefined>): string {
  return join(
    env.CLAUDE_CONFIG_DIR ?? join(env.HOME ?? homedir(), ".claude"),
    "projects",
  );
}

/** The session's own transcript and its subagents', or null when the
 * session's transcript is not there. */
export function sessionTranscripts(
  root: string,
  session: string,
): string[] | null {
  if (!existsSync(root)) return null;
  for (const project of readdirSync(root)) {
    const main = join(root, project, `${session}.jsonl`);
    if (!existsSync(main)) continue;
    const subagents = join(root, project, session, "subagents");
    const extra = existsSync(subagents)
      ? readdirSync(subagents)
          .filter((name) => name.endsWith(".jsonl"))
          .map((name) => join(subagents, name))
      : [];
    return [main, ...extra];
  }
  return null;
}

/** A session's transcripts, each read, with each agent's `.meta.json`, or
 * null when the session's own transcript is not there. */
export function readSession(
  root: string,
  session: string,
  read: (path: string) => string = (p) => readFileSync(p, "utf8"),
): TranscriptFile[] | null {
  const paths = sessionTranscripts(root, session);
  if (!paths) return null;
  return paths.map((path, i) => {
    if (i === 0) return { path, text: read(path), agent: null, meta: null };
    const agent = basename(path, ".jsonl").replace(/^agent-/, "");
    let meta: AgentMeta | null = null;
    try {
      const parsed = JSON.parse(
        read(path.replace(/\.jsonl$/, ".meta.json")),
      ) as unknown;
      if (parsed && typeof parsed === "object") meta = parsed as AgentMeta;
    } catch {
      meta = null;
    }
    return { path, text: read(path), agent, meta };
  });
}

/** Whose requests a measure counts, in a session with agents that work for
 * a ticket of their own. */
export type Share = {
  /** Those agents, by their runs. None counts in what is measured by
   * time. */
  tied: ReadonlySet<string>;
  /** The ones to count, each from its own time. */
  agents: ReadonlyMap<string, string>;
  /** Whether what is measured by time counts at all. */
  timed: boolean;
};

/** What this session spent from `since`, or since it started, up to
 * `until`. */
export function measureSession(
  root: string,
  session: string,
  since: string | null,
  until: string | null = null,
  share: Share = { tied: new Set(), agents: new Map(), timed: true },
): Measured {
  if (!session) return { ok: false, reason: "the session has no ID" };
  const files = readSession(root, session);
  if (!files) return { ok: false, reason: `no transcript for ${session}` };
  const texts = files.map((f) => f.text);
  if (unreadable(texts)) {
    const version = versionIn(texts);
    return {
      ok: false,
      reason: `this Lunamill can't read ${claudeCode(version)} transcript`,
      unreadable: { version },
    };
  }
  if (share.timed && share.tied.size === 0)
    return { ok: true, spend: spendIn(texts, since, until) };
  const to = until === null ? Infinity : Date.parse(until);
  const from = (agent: string | null): number => {
    if (agent !== null && share.tied.has(agent)) {
      const own = share.agents.get(agent);
      return own === undefined ? Infinity : Date.parse(own);
    }
    if (!share.timed) return Infinity;
    return since === null ? -Infinity : Date.parse(since);
  };
  const counted = requestsOf(files).filter((r) => {
    const at = Date.parse(r.at);
    return at >= from(r.agent) && at < to;
  });
  return { ok: true, spend: spendOf(counted) };
}
