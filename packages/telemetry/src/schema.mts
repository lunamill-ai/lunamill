// The events Lunamill sends to lunamill.ai: one envelope and a handful of
// types, numbers and ids only. Every field is listed here, with what it may
// hold, and `validateEvent` keeps only the fields listed: a field added
// anywhere else is dropped, never sent. The CLI builds its events through
// it, and the server checks what it receives with the same code.
//
// Never here: code, diffs, prompts, transcripts, ticket or pull request
// text, file paths, or branch names.

/** The schema's version. The server accepts this one and the one before. */
export const SCHEMA_VERSION = 1;

/** The most events one request may carry. */
export const MAX_BATCH = 100;

/** The most bytes one request's body may hold, before compression. */
export const MAX_BODY_BYTES = 1_000_000;

export const STAGES = [
  "refine",
  "build",
  "review",
  "answer",
  "conflict",
  "dependency",
  "other",
] as const;
export type Stage = (typeof STAGES)[number];

export const OUTCOMES = ["pr", "stopped", "nothing", "failed"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const PR_STATES = [
  "opened",
  "ready",
  "draft",
  "merged",
  "closed",
  "reopened",
] as const;
export type PrState = (typeof PR_STATES)[number];

/** How one attempt of one CI run ended. */
export const CI_RESULTS = ["passed", "failed", "canceled", "skipped"] as const;
export type CiResult = (typeof CI_RESULTS)[number];

/** A ticket's state in its ticket system: open, or closed as completed or
 * as not planned. */
export const TICKET_STATES = ["open", "completed", "not planned"] as const;
export type TicketState = (typeof TICKET_STATES)[number];

/** Whether a run is a skill or an agent. */
export const RUN_KINDS = ["skill", "agent"] as const;
export type RunKind = (typeof RUN_KINDS)[number];

/** Where a skill or an agent comes from. A `personal` run carries no
 * name. */
export const RUN_SOURCES = [
  "lunamill",
  "repository",
  "plugin",
  "built-in",
  "personal",
] as const;
export type RunSource = (typeof RUN_SOURCES)[number];

/** How a run's end is known. */
export const RUN_ENDS = ["exact", "skill-end", "rule"] as const;
export type RunEnd = (typeof RUN_ENDS)[number];

/** What a field may hold: a check, and whether it may be left out. */
type Field = { check: (value: unknown) => boolean; optional?: boolean };

const ID = /^[A-Za-z0-9_.:@/#-]+$/;

const text = (max: number, pattern: RegExp = ID): Field => ({
  check: (v) => typeof v === "string" && v.length <= max && pattern.test(v),
});
const count = (): Field => ({
  check: (v) => typeof v === "number" && Number.isInteger(v) && v >= 0,
});
const amount = (): Field => ({
  check: (v) => typeof v === "number" && Number.isFinite(v) && v >= 0,
});
const flag = (): Field => ({ check: (v) => typeof v === "boolean" });
const oneOf = (values: readonly string[]): Field => ({
  check: (v) => typeof v === "string" && values.includes(v),
});
const nullable = (f: Field): Field => ({
  check: (v) => v === null || f.check(v),
  optional: true,
});
const optional = (f: Field): Field => ({ ...f, optional: true });

const time = (): Field => ({
  check: (v) =>
    typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)),
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The envelope every event shares. */
const ENVELOPE = {
  id: text(36, UUID),
  v: {
    check: (v: unknown) =>
      v === SCHEMA_VERSION || (SCHEMA_VERSION > 1 && v === SCHEMA_VERSION - 1),
  },
  type: { check: (v: unknown) => typeof v === "string" && v in TYPES },
  at: time(),
  where: oneOf(["local", "cloud"]),
  repo: nullable(text(140, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/)),
  ticket: nullable(text(140)),
  pr: nullable(count()),
  stage: nullable(oneOf(STAGES)),
  session: nullable(text(80)),
  lunamill: nullable(text(40)),
  skills: nullable(text(64, /^[0-9a-f]+$/)),
} satisfies Record<string, Field>;

const TOKENS = {
  input: count(),
  cacheWrite5m: count(),
  cacheWrite1h: count(),
  cacheRead: count(),
  output: count(),
};

/** Each event type, and what its `data` holds. */
const TYPES = {
  "stage.started": {},
  "stage.ended": { outcome: oneOf(OUTCOMES), ms: optional(count()) },
  "session.usage": {
    model: text(80),
    ...TOKENS,
    usd: optional(amount()),
    turns: optional(count()),
    ms: optional(count()),
  },
  "session.active": { ms: count() },
  /** One request to a model. `agent` is the ID of the call that started
   * the agent that made it, or null for the session's own. */
  "session.request": {
    model: text(80),
    ...TOKENS,
    usd: optional(amount()),
    agent: nullable(text(80)),
  },
  /** One stretch of working time, from `start` to `at`. */
  "session.working": { start: time() },
  /** From `start` to `at`, the session worked on the event's ticket, pull
   * request, and stage. */
  "session.work": { start: time() },
  "run.started": {
    run: text(80),
    kind: oneOf(RUN_KINDS),
    name: optional(text(80)),
    source: oneOf(RUN_SOURCES),
    parent: nullable(text(80)),
  },
  "run.ended": { run: text(80), ended: oneOf(RUN_ENDS) },
  "ticket.status": { from: nullable(text(40)), to: text(40) },
  "ticket.state": { state: oneOf(TICKET_STATES) },
  /** `draft` is whether an `opened` pull request opened as a draft. */
  "pr.state": { state: oneOf(PR_STATES), draft: optional(flag()) },
  /** Which ticket the pull request `pr` builds: `ticket`, or none when it
   * is null. */
  "pr.ticket": {},
  /** No longer sent: kept so an older Lunamill's events are still taken. */
  "ci.result": { passed: flag(), ms: optional(count()) },
  /** One attempt of one workflow run, at when it finished. `workflow` is
   * GitHub's ID for the workflow, never its name or path. */
  "ci.run": {
    commit: text(64, /^[0-9a-f]+$/),
    workflow: text(40, /^[0-9]+$/),
    start: time(),
    result: oneOf(CI_RESULTS),
  },
} satisfies Record<string, Record<string, Field>>;

export type EventType = keyof typeof TYPES;
export const EVENT_TYPES = Object.keys(TYPES) as EventType[];

/** The names of the fields every event carries, `data` left out, and of
 * those in each type's `data`: what the docs' list is checked against. */
export const ENVELOPE_FIELDS: readonly string[] = Object.keys(ENVELOPE);
export const DATA_FIELDS: Readonly<Record<string, readonly string[]>> =
  Object.fromEntries(
    Object.entries(TYPES).map(([type, fields]) => [type, Object.keys(fields)]),
  );

export type Tokens = {
  input: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
  output: number;
};

/** What each type's `data` holds. */
export type EventData = {
  "stage.started": Record<string, never>;
  "stage.ended": { outcome: Outcome; ms?: number };
  "session.usage": Tokens & {
    model: string;
    usd?: number;
    turns?: number;
    ms?: number;
  };
  "session.active": { ms: number };
  "session.request": Tokens & {
    model: string;
    usd?: number;
    agent: string | null;
  };
  "session.working": { start: string };
  "session.work": { start: string };
  "run.started": {
    run: string;
    kind: RunKind;
    name?: string;
    source: RunSource;
    parent: string | null;
  };
  "run.ended": { run: string; ended: RunEnd };
  "ticket.status": { from?: string | null; to: string };
  "ticket.state": { state: TicketState };
  "pr.state": { state: PrState; draft?: boolean };
  "pr.ticket": Record<string, never>;
  "ci.result": { passed: boolean; ms?: number };
  "ci.run": {
    commit: string;
    workflow: string;
    start: string;
    result: CiResult;
  };
};

/** One event, as it is sent. */
export type TelemetryEvent<T extends EventType = EventType> = {
  id: string;
  v: number;
  type: T;
  at: string;
  where: "local" | "cloud";
  repo: string | null;
  ticket: string | null;
  pr: number | null;
  stage: Stage | null;
  session: string | null;
  lunamill: string | null;
  skills: string | null;
  data: EventData[T];
};

export type Checked =
  { ok: true; event: TelemetryEvent } | { ok: false; reason: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The fields of `input` that `fields` lists, each checked, or the first
 * that fails. A field `fields` does not list is dropped. */
function pick(
  input: Record<string, unknown>,
  fields: Record<string, Field>,
  where: string,
):
  { ok: true; value: Record<string, unknown> } | { ok: false; reason: string } {
  const value: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(fields)) {
    const v = input[name];
    if (v === undefined) {
      if (field.optional) continue;
      return { ok: false, reason: `${where}${name} is missing` };
    }
    if (!field.check(v))
      return { ok: false, reason: `${where}${name} is not valid` };
    value[name] = v;
  }
  return { ok: true, value };
}

/** The event as it may be sent: only the listed fields, each checked. An
 * envelope field left out is null; a data field left out stays out. */
export function validateEvent(input: unknown): Checked {
  if (!isRecord(input)) return { ok: false, reason: "not an object" };
  const envelope = pick(input, ENVELOPE, "");
  if (!envelope.ok) return envelope;
  const type = envelope.value.type as EventType;
  const data = pick(
    isRecord(input.data) ? input.data : {},
    TYPES[type],
    "data.",
  );
  if (!data.ok) return data;
  const start = data.value.start;
  if (
    (type === "session.working" || type === "session.work") &&
    Date.parse(start as string) > Date.parse(envelope.value.at as string)
  )
    return { ok: false, reason: "data.start is after at" };
  const event = {
    ...Object.fromEntries(Object.keys(ENVELOPE).map((k) => [k, null])),
    ...envelope.value,
    data: data.value,
  } as TelemetryEvent;
  return { ok: true, event };
}
