// `lunamill guard reader`: refuses a `lunamill` command that writes to a
// ticket or a pull request when a `lunamill-ticket-reader` runs it. The
// session that started the reader does the writing. A write that goes around
// Lunamill, such as `gh issue edit`, is left to the reader's instructions.
import { basename } from "node:path";
import { commandsOf } from "./guard-ticket-text.mts";
import { READER } from "./lib/work-agents.mts";

export const READER_REFUSAL =
  "Blocked by lunamill guard reader: a reader writes nothing to a ticket or a pull request. Hand what you found back to the session that started you.";

/** The `lunamill ticket` commands that only read, whatever they are given. */
const READS = new Set([
  "view",
  "answers",
  "list",
  "blockers",
  "supports",
  "link",
  "branch",
  "next",
]);

/** Commands whose words are text, so one that names a `lunamill` command
 * does not run it. */
const TEXT = new Set([
  "#",
  "echo",
  "printf",
  "grep",
  "rg",
  "sed",
  "awk",
  "git",
]);

const SHELLS = new Set(["bash", "sh", "zsh", "eval"]);

/** The words after `lunamill` in each command a shell line runs with it. */
function lunamillCalls(line: string): string[][] {
  const calls: string[][] = [];
  const script = `${line}\n`.replace(
    /<<-?[ \t]*(['"]?)(\w+)\1[\s\S]*?\n[ \t]*\2(?=\n|$)/g,
    "",
  );
  for (const words of commandsOf(script)) {
    for (const word of words) {
      if (words.some((w) => SHELLS.has(basename(w))) && /\s/.test(word))
        calls.push(...lunamillCalls(word));
      for (const [, inner] of word.matchAll(/\$\(([^)]*)\)?/g))
        calls.push(...lunamillCalls(inner!));
      for (const [, inner] of word.matchAll(/`([^`]*)`/g))
        calls.push(...lunamillCalls(inner!));
    }
    if (TEXT.has(basename(words[0] ?? ""))) continue;
    const at = words.findIndex((w) =>
      ["lunamill", "lunamill.js"].includes(basename(w)),
    );
    if (at !== -1) calls.push(words.slice(at + 1));
  }
  return calls;
}

const given = (args: string[], flag: string) =>
  args.some((a) => a === flag || a.startsWith(`${flag}=`));

/** Whether a `lunamill` command, by its words, may write to a ticket or a
 * pull request. */
function writes([word, sub, ...args]: string[]): boolean {
  if (word === "pr" || word === "follow-up") return true;
  if (word === "corrections") return sub !== "list";
  if (word !== "ticket" || sub === undefined || READS.has(sub)) return false;
  if (sub === "label")
    return (
      !given(args, "--was-removed") ||
      given(args, "--add") ||
      given(args, "--remove")
    );
  if (sub === "repositories")
    return given(args, "--set") || given(args, "--add");
  return true;
}

/** The refusal for this Bash call, or null to let it through. */
export function checkReader(input: {
  agent_type?: string;
  tool_input?: { command?: string };
}): string | null {
  if (input.agent_type !== READER) return null;
  return lunamillCalls(input.tool_input?.command ?? "").some(writes)
    ? READER_REFUSAL
    : null;
}
