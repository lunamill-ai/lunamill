// Which skills and agents a session ran, and when each started and ended,
// read from the same transcripts as its usage. An agent has a transcript of
// its own, so its start and end are exact. A skill's end is not written
// anywhere: it comes from an end mark (`lunamill skill end NAME`), from the
// cloud run that started it, or from the rules below. The format is Claude
// Code's own, as usage.mts says. Node built-ins only, like usage.mts.
import { basename, sep } from "node:path";
import type { AgentMeta, TranscriptFile } from "./usage.mts";

export type RunKind = "skill" | "agent";
export type RunSource =
  "lunamill" | "repository" | "plugin" | "built-in" | "personal";
export type RunEnd = "exact" | "skill-end" | "rule";

/** One run, with its start and the end the transcripts give it so far. */
export type Run = {
  run: string;
  kind: RunKind;
  /** Left out for a `personal` run. */
  name?: string;
  source: RunSource;
  parent: string | null;
  at: string;
  ends: { at: string; ended: RunEnd }[];
  /** For a skill an agent ran, that agent's run. */
  readFrom?: string;
};

/** A plugin the coding agent has installed, from its
 * `plugins/installed_plugins.json`. */
export type Plugin = {
  plugin: string;
  marketplace: string;
  installPath: string;
};

export type Where = {
  /** The repository's root: its main checkout on a machine. */
  repo: string;
  /** Lunamill's own skills and agents, by name. */
  lunamillSkills: ReadonlySet<string>;
  lunamillAgents: ReadonlySet<string>;
  /** The agents the repository's `.claude/agents/` defines. */
  repoAgents: ReadonlySet<string>;
  /** The installed plugins from a marketplace whose names may be sent. */
  plugins: readonly Plugin[];
  /** In a cloud run, the skill the run started, which ends with the
   * session. */
  cloudSkill?: string;
  /** Whether the session has ended, so every skill still open ends at its
   * last entry. */
  final?: boolean;
};

/** The coding agent's own agents, for a `.meta.json` with no
 * `isBuiltIn`. */
export const BUILT_IN_AGENTS = new Set([
  "general-purpose",
  "Explore",
  "Plan",
  "fork",
  "web-fetch",
  "claude-code-guide",
  "statusline-setup",
]);

const LOADED = "Base directory for this skill:";
const COMMAND = /<command-name>\/?([^<\s]+)<\/command-name>/;

type Block = {
  type?: string;
  id?: string;
  name?: string;
  input?: { skill?: unknown; command?: unknown; run_in_background?: unknown };
  tool_use_id?: string;
  is_error?: boolean;
  content?: unknown;
  text?: string;
};

type Entry = {
  type?: string;
  uuid?: string;
  timestamp?: string;
  isMeta?: boolean;
  sourceToolUseID?: string;
  message?: { content?: unknown };
};

function parse(text: string): Entry[] {
  const entries: Entry[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line) as Entry;
      if (e && typeof e === "object") entries.push(e);
    } catch {
      continue;
    }
  }
  return entries;
}

const blocksOf = (e: Entry): Block[] =>
  Array.isArray(e.message?.content) ? (e.message.content as Block[]) : [];

/** A user entry's text, whether its content is a string or blocks. */
function textOf(e: Entry): string {
  const c = e.message?.content;
  if (typeof c === "string") return c;
  if (!Array.isArray(c)) return "";
  return (c as Block[])
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n");
}

const resultText = (b: Block): string =>
  typeof b.content === "string"
    ? b.content
    : Array.isArray(b.content)
      ? (b.content as Block[])
          .map((c) => (typeof c.text === "string" ? c.text : ""))
          .join("\n")
      : "";

const timeOf = (e: Entry): number =>
  e.timestamp ? Date.parse(e.timestamp) : NaN;

/** The shell commands of a command line, each with its words, split at
 * `&&`, `||`, `;`, `|`, and new lines outside quotes. A word inside quotes
 * is never the start of a command. */
export function commandsIn(line: string): string[][] {
  const commands: string[][] = [];
  let words: string[] = [];
  let word = "";
  let quoted = false;
  let quote: string | null = null;
  const endWord = () => {
    if (word || quoted) words.push(quoted ? `\0${word}` : word);
    word = "";
    quoted = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length) commands.push(words);
    words = [];
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < line.length)
        word += line[++i];
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      quoted = true;
    } else if (c === "\\" && i + 1 < line.length) word += line[++i];
    else if (c === "\n" || c === ";") endCommand();
    else if (c === "&" && line[i + 1] === "&") {
      endCommand();
      i++;
    } else if (c === "|") {
      endCommand();
      if (line[i + 1] === "|") i++;
    } else if (c === " " || c === "\t") endWord();
    else word += c;
  }
  endCommand();
  // A quoted word was marked so it never matches a command's name.
  return commands;
}

const isLunamill = (words: string[]) => words[0] === "lunamill";

const REDIRECT = /^(\d*|&)[<>]/;

/** The skill names a `Bash` call ends. With its output to read, they are
 * the `ended NAME` lines `skill end` printed, since a command line can be
 * written in more ways than it can be read. Without it, they come from
 * each `lunamill skill end NAME` command. */
function endMarksOf(
  command: string,
  output: string | null,
  commands: string[][],
): string[] {
  if (!/(^|\s)skill\s+end(\s|$)/.test(command)) return [];
  if (output !== null)
    return output
      .split("\n")
      .map((l) => /^ended (\S+)$/.exec(l.trim())?.[1])
      .filter((n) => n !== undefined);
  return commands
    .filter(
      (w) =>
        isLunamill(w) &&
        w[1] === "skill" &&
        w[2] === "end" &&
        w.length >= 4 &&
        (w.length === 4 || REDIRECT.test(w[4]!)),
    )
    .map((w) => w[3]!.replace(/^\0/, ""));
}

const startsWork = (commands: string[][]) =>
  commands.some(
    (w) =>
      isLunamill(w) &&
      w[1] === "ticket" &&
      (w[2] === "claim" || w[2] === "refining"),
  );

/** Where a skill loaded from `dir` comes from, and the name it is sent
 * with. */
function skillSource(
  dir: string,
  name: string,
  where: Where,
): { source: RunSource; name?: string } {
  const own = `${where.repo}${sep}.claude${sep}skills${sep}`;
  if (dir.startsWith(own))
    return where.lunamillSkills.has(name)
      ? { source: "lunamill", name }
      : { source: "repository", name };
  const plugin = where.plugins.find(
    (p) => dir === p.installPath || dir.startsWith(`${p.installPath}${sep}`),
  );
  if (plugin)
    return {
      source: "plugin",
      name: `${plugin.plugin}:${name.includes(":") ? name.split(":").pop()! : basename(dir)}`,
    };
  if (dir.split(/[\\/]/).includes("bundled-skills"))
    return { source: "built-in", name };
  return { source: "personal" };
}

/** Where an agent comes from, and the name it is sent with. */
function agentSource(
  meta: AgentMeta | null,
  where: Where,
): { source: RunSource; name?: string } {
  const name = typeof meta?.agentType === "string" ? meta.agentType : null;
  if (name === null) return { source: "personal" };
  if (where.lunamillAgents.has(name)) return { source: "lunamill", name };
  if (where.repoAgents.has(name)) return { source: "repository", name };
  if (
    meta!.isBuiltIn === true ||
    (meta!.isBuiltIn === undefined && BUILT_IN_AGENTS.has(name))
  )
    return { source: "built-in", name };
  const [plugin, agent] = name.split(":");
  if (agent) {
    const found = where.plugins.filter((p) => p.plugin === plugin);
    if (found.length === 1) return { source: "plugin", name };
  }
  return { source: "personal" };
}

type Open = {
  run: Run;
  /** The skill's name as it was invoked. */
  invoked: string;
  marked: boolean;
};

/** The ID an agent's transcript is known by: the call that started it, or
 * its own ID when its `.meta.json` could not be read. */
export const agentRunOf = (file: TranscriptFile): string | null =>
  file.agent === null ? null : (file.meta?.toolUseId ?? `agent:${file.agent}`);

/** Each skill and agent run the transcripts hold, with its start and its
 * end so far. */
export function runsIn(files: TranscriptFile[], where: Where): Run[] {
  const parsed = files.map((f) => ({ file: f, entries: parse(f.text) }));
  let last = -Infinity;
  for (const { entries } of parsed)
    for (const e of entries) {
      const t = timeOf(e);
      if (t > last) last = t;
    }
  const lastAt = Number.isFinite(last) ? new Date(last).toISOString() : null;
  const runs: Run[] = [];
  /** Each `Agent` call's parent, by the call's ID. */
  const agentParents = new Map<string, string | null>();
  /** The cloud run's own skill: its session's first run of that name. */
  let cloud = null as Run | null;

  for (const { file, entries } of parsed) {
    const self = agentRunOf(file);
    const open: Open[] = [];
    /** The latest run of each name in this transcript. */
    const latest = new Map<string, Open>();
    const results = new Map<string, Block>();
    for (const e of entries)
      if (e.type === "user")
        for (const b of blocksOf(e))
          if (b.type === "tool_result" && b.tool_use_id)
            results.set(b.tool_use_id, b);
    const pending = new Map<string, { name: string; at: string }>();
    let typed: { uuid: string; name: string; at: string } | null = null;

    const end = (o: Open, at: string, ended: RunEnd) => {
      o.run.ends = [{ at, ended }];
      const i = open.indexOf(o);
      if (i >= 0) open.splice(i, 1);
    };
    /** Ends `o` and every run still open inside it. */
    const endWithin = (o: Open, at: string, ended: RunEnd) => {
      const i = open.indexOf(o);
      for (const inner of open.slice(i + 1).toReversed())
        end(inner, at, "rule");
      end(o, at, ended);
    };
    const endUnmarked = (at: string) => {
      for (const o of open.filter((x) => !x.marked)) end(o, at, "rule");
    };

    const start = (
      run: string,
      name: string,
      at: string,
      dir: string,
      instructions: string,
    ) => {
      endUnmarked(at);
      for (const o of open.filter((x) => x.invoked === name))
        endWithin(o, at, "rule");
      const { source, name: sent } = skillSource(dir, name, where);
      // A copy of one of Lunamill's own skills from before 0.1.30 holds no
      // mark, and would end at its own first `lunamill` command.
      const marked =
        source === "lunamill" || instructions.includes("lunamill skill end");
      const parent =
        open.filter((o) => o.marked).at(-1)?.run.run ?? self ?? null;
      const r: Run = {
        run,
        kind: "skill",
        ...(sent === undefined ? {} : { name: sent }),
        source,
        parent,
        at,
        ends: [],
        ...(self === null ? {} : { readFrom: self }),
      };
      runs.push(r);
      if (self === null && cloud === null && name === where.cloudSkill)
        cloud = r;
      const o = { run: r, invoked: name, marked };
      open.push(o);
      latest.set(name, o);
    };

    for (const e of entries) {
      const at = e.timestamp ?? null;
      if (e.type === "assistant" && at) {
        for (const b of blocksOf(e)) {
          if (b.type !== "tool_use" || !b.id) continue;
          if (b.name === "Skill" && typeof b.input?.skill === "string")
            pending.set(b.id, { name: b.input.skill, at });
          else if (b.name === "Agent" || b.name === "Task")
            agentParents.set(b.id, open.at(-1)?.run.run ?? self ?? null);
          else if (b.name === "Bash" && typeof b.input?.command === "string") {
            const commands = commandsIn(b.input.command);
            if (startsWork(commands)) {
              const s = open.at(-1);
              if (s) {
                s.run.parent = null;
                for (const o of open.slice(0, -1).toReversed())
                  end(o, s.run.at, "rule");
              }
            }
            const result = results.get(b.id);
            const output =
              result && b.input.run_in_background !== true
                ? resultText(result)
                : null;
            for (const name of endMarksOf(b.input.command, output, commands)) {
              const o = open.filter((x) => x.invoked === name).at(-1);
              if (o) endWithin(o, at, "skill-end");
              else {
                const done = latest.get(name);
                if (done && !open.includes(done))
                  done.run.ends = [{ at, ended: "skill-end" }];
              }
            }
            if (commands.some(isLunamill)) endUnmarked(at);
          }
        }
        continue;
      }
      if (e.type !== "user") continue;
      for (const b of blocksOf(e))
        if (b.type === "tool_result" && b.tool_use_id && b.is_error)
          pending.delete(b.tool_use_id);
      const text = textOf(e);
      if (text.startsWith(LOADED)) {
        const dir = text.slice(LOADED.length).split("\n")[0]!.trim();
        const id =
          e.sourceToolUseID && pending.has(e.sourceToolUseID)
            ? e.sourceToolUseID
            : [...pending.keys()].at(-1);
        if (id !== undefined) {
          const call = pending.get(id)!;
          pending.delete(id);
          start(id, call.name, call.at, dir, text);
        } else if (typed) {
          endUnmarked(typed.at);
          start(typed.uuid, typed.name, typed.at, dir, text);
        }
        typed = null;
        continue;
      }
      const command = e.isMeta ? null : COMMAND.exec(text);
      if (command && e.uuid && at)
        typed = { uuid: e.uuid, name: command[1]!, at };
      else if (!e.isMeta && blocksOf(e).every((b) => b.type !== "tool_result"))
        typed = null;
    }

    if (where.final && lastAt)
      for (const o of open.toReversed()) end(o, lastAt, "rule");

    if (self !== null) {
      const timed = entries.filter((e) => !Number.isNaN(timeOf(e)));
      // Its transcript opens with copies of the owner's earlier messages, as
      // attachments that keep the times those were sent.
      const own = timed.filter(
        (e) => e.type === "user" || e.type === "assistant",
      );
      if (own.length > 0) {
        const { source, name } = agentSource(file.meta, where);
        runs.push({
          run: self,
          kind: "agent",
          ...(name === undefined ? {} : { name }),
          source,
          parent: null,
          at: new Date(Math.min(...own.map(timeOf))).toISOString(),
          ends: [
            {
              at: new Date(Math.max(...timed.map(timeOf))).toISOString(),
              ended: "exact",
            },
          ],
        });
      }
    }
  }

  for (const r of runs)
    if (r.kind === "agent") r.parent = agentParents.get(r.run) ?? null;

  if (cloud && lastAt) cloud.ends = [{ at: lastAt, ended: "exact" }];
  return runs;
}

/** Whether a `user` entry is a message that came in: neither a tool's
 * result nor marked `isMeta`. */
const cameIn = (e: Entry) =>
  e.type === "user" &&
  !e.isMeta &&
  blocksOf(e).every((b) => b.type !== "tool_result");

/** The start of the skill that started a stage: the innermost skill open
 * in the session's own transcript, when it started after `since` and no
 * message came in after its start. Null otherwise. */
export function opener(
  files: TranscriptFile[],
  where: Omit<Where, "final">,
  since: string,
): string | null {
  const own = files.filter((f) => f.agent === null);
  const open = runsIn(own, where).filter(
    (r) => r.kind === "skill" && r.ends.length === 0,
  );
  const inner = open.reduce<Run | null>(
    (a, r) => (a === null || Date.parse(r.at) >= Date.parse(a.at) ? r : a),
    null,
  );
  if (!inner) return null;
  const at = Date.parse(inner.at);
  if (!(at > Date.parse(since))) return null;
  for (const f of own)
    for (const e of parse(f.text)) if (cameIn(e) && timeOf(e) > at) return null;
  return inner.at;
}
