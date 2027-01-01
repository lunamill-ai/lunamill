// What a reader of the docs is told about what is not built, and how they
// are told to run the command.
import { fencedLines } from "../src/lib/fences.mts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import {
  DATA_FIELDS,
  ENVELOPE_FIELDS,
  EVENT_TYPES,
  type TelemetryEvent,
  validateEvent,
} from "@lunamill-ai/telemetry";
import { load } from "js-yaml";
import { describe, expect, it } from "vitest";
import { BUILT } from "../src/tool-names.mts";
import {
  MOVED_KEYS,
  movesIn,
  parseSettings,
  PHASES,
  SETTINGS_KEYS,
  ROLE_SHAPE,
  ROLES,
  SESSION_MINUTES,
} from "../src/config.mts";
import { factoryWorkflow } from "../src/workflow-files.mts";
import { ROLES as LOOKS } from "../src/lib/output.mts";
import { DOCS_PAGES, INSTALL_COMMAND } from "../src/lib/docs-page.mts";

const PACKAGE = ".";
const CLI = "docs/reference/cli.md";
const CLI_INTERNAL = "docs/reference/cli-internal.md";
const SETTINGS = "docs/reference/config";

/** Every page a reader reads, by its path from the package. */
const pages = () => [
  "README.md",
  ...readdirSync(join(PACKAGE, "docs"), { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => `docs/${f}`),
];

const read = (page: string) => readFileSync(join(PACKAGE, page), "utf8");

/** Every settings page, as one text: a key's entry is on its own page. */
const settingsText = () =>
  readdirSync(join(PACKAGE, SETTINGS))
    .filter((f) => f.endsWith(".md"))
    .sort()
    .map((f) => read(`${SETTINGS}/${f}`))
    .join("\n");

/** The page of a top-level settings key. */
const settingsPage = (key: string) => `${SETTINGS}/${key}.md`;

/** The commands `docs/cli.md`'s tables mark Planned in their last cell, as
 * written there without `npx --no-install` and their arguments, such as
 * `lunamill poller --once`. */
export function plannedCommands(cli: string): string[] {
  return cli
    .split("\n")
    .filter((line) => /^\| `(?:npx --no-install )?lunamill/.test(line))
    .filter((line) => {
      const cells = line.split("|").map((c) => c.trim());
      return cells[cells.length - 2] === "Planned";
    })
    .map((line) => /`(?:npx --no-install )?(lunamill[^`]*)`/.exec(line)![1])
    .map((command) =>
      command
        .split(" ")
        .filter((word) => !/^[A-Z]/.test(word))
        .join(" "),
    );
}

// Emphasis is written with either mark, and Prettier turns `*` into `_`.
const MARK = /[*_]\[?Planned/;

/** For each line of `text` outside a code block, the whole paragraph it
 * sits in: the run of lines between blank lines, where a list item starts a
 * paragraph of its own. */
function paragraphs(lines: string[]): string[] {
  const whole: string[] = new Array(lines.length).fill("");
  let inCode = false;
  let start = -1;
  const close = (end: number) => {
    if (start < 0) return;
    const text = lines.slice(start, end).join(" ");
    for (let i = start; i < end; i++) whole[i] = text;
    start = -1;
  };
  lines.forEach((line, i) => {
    if (line.trim().startsWith("```")) {
      close(i);
      inCode = !inCode;
    } else if (inCode) return;
    else if (!line.trim()) close(i);
    else if (start < 0) start = i;
    else if (/^\s*(?:[-*]|\d+\.) /.test(line)) {
      close(i);
      start = i;
    }
  });
  close(lines.length);
  return whole;
}

/** Each line of `text` that names a planned command without the mark: a
 * line of prose whose paragraph does not hold it, a table row that does not,
 * or a line in a code block whose nearest paragraph above does not. A section
 * whose heading holds the mark is marked whole, its subsections included. A
 * command is named after a backtick,
 * `npx --no-install `, or the start of a line, so prose such as "a lunamill
 * update" is not one. `docs/cli.md`'s own table rows are marked by their
 * last cell. */
export function unmarked(
  text: string,
  planned: string[],
  isCli = false,
): string[] {
  const names = (line: string) =>
    planned.some((command) =>
      new RegExp(
        `(?:\`|npx --no-install |^\\s*)${command.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")}(?![\\w-])`,
      ).test(line),
    );
  const found: string[] = [];
  let inCode = false;
  let paragraph: string[] = [];
  let blank = true;
  // The level of the heading whose mark covers the lines below, or 0.
  let markedLevel = 0;
  const lines = text.split("\n");
  const whole = paragraphs(lines);
  for (const [i, line] of lines.entries()) {
    const heading = inCode ? null : /^(#+) /.exec(line);
    if (heading) {
      const level = heading[1].length;
      if (markedLevel && level <= markedLevel) markedLevel = 0;
      if (!markedLevel && MARK.test(line)) markedLevel = level;
    }
    if (markedLevel) continue;
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      if (names(line) && !MARK.test(paragraph.join(" ")))
        found.push(line.trim());
      continue;
    }
    if (!line.trim()) blank = true;
    else {
      paragraph = blank ? [line] : [...paragraph, line];
      blank = false;
    }
    if (isCli && line.startsWith("|")) continue;
    // A table row with a state column, such as "What is built", is marked by
    // a cell that starts with Planned.
    if (
      line.startsWith("|") &&
      line.split("|").some((c) => /^\s*Planned/.test(c))
    )
      continue;
    const scope = line.startsWith("|") ? line : whole[i];
    if (names(line) && !MARK.test(scope)) found.push(line.trim());
  }
  return found;
}

/** The settings keys with an entry of their own on the settings pages, as
 * their headings write them, such as `tickets.columns`. */
export function settingsEntries(settings: string): string[] {
  return [...settings.matchAll(/^#+ `([a-z.-]+)`$/gm)].map((m) => m[1]);
}

// In every settings file, so no reader looks them up.
const IN_EVERY_FILE = ["version", "repository"];

/** Whether a dotted path names a settings key, so `rules.md` is not one. */
function isSetting(path: string): boolean {
  const parts = path.split(".");
  return parts.every((part, i) =>
    SETTINGS_KEYS[parts.slice(0, i).join(".")]?.includes(part),
  );
}

/** Each line that runs lunamill through `npx`. lunamill is installed
 * once on a machine, so every page, skill, and message names the command
 * `lunamill`: no copy is left in a repository for `npx` to find, and a bare
 * `npx lunamill` can run another package of that name. */
export function npxLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .filter((line) => /\bnpx (--no-install )?lunamill\b/.test(line))
    .map((line) => line.trim());
}

/** Each fenced code block, by its tag and its trimmed lines. */
function codeBlocks(text: string): { tag: string; lines: string[] }[] {
  const found: { tag: string; lines: string[] }[] = [];
  let open: { tag: string; fence: string; lines: string[] } | null = null;
  for (const line of text.split(/\r?\n/)) {
    const mark = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
    if (open === null) {
      if (mark) open = { tag: mark[2], fence: mark[1], lines: [] };
      continue;
    }
    const closes =
      mark &&
      mark[1][0] === open.fence[0] &&
      mark[1].length >= open.fence.length &&
      mark[2] === "";
    if (!closes) {
      open.lines.push(line.trim());
      continue;
    }
    found.push({ tag: open.tag, lines: open.lines });
    open = null;
  }
  return found;
}

const first = (block: { tag: string; lines: string[] }) =>
  `${block.tag || "(no tag)"}: ${block.lines[0] ?? ""}`;

/** Each code block whose tag does not match whether it shows a `$` prompt,
 * by its first line. A block with a prompt is a command and what it
 * printed, tagged `console`, and the docs site copies only its commands; a
 * block tagged `text`, or not at all, is output, and gets no Copy button. */
export function mistaggedTranscripts(text: string): string[] {
  return codeBlocks(text)
    .filter(
      (b) => b.lines.some((l) => l.startsWith("$ ")) !== (b.tag === "console"),
    )
    .map(first);
}

/** Each code block that starts with a `/lunamill-` slash command and is not
 * tagged `agent`, by its first line. The docs site draws an `agent` block
 * under "AI coding agent", so the reader sees it is typed into their
 * coding agent's session and not their terminal. */
export function untaggedAgentCommands(text: string): string[] {
  return codeBlocks(text)
    .filter((b) => b.lines[0]?.startsWith("/lunamill-") && b.tag !== "agent")
    .map(first);
}

/** Each settings key `text` names in backticks whose first mention is not a
 * link to its entry on its settings page. A key is named alone, by a
 * path under it, or with a value, as `builds.trigger: manual`, and its entry
 * is the longest of `entries` its path starts with. Code blocks and headings
 * are not read. */
export function unlinkedSettings(text: string, entries: string[]): string[] {
  const prose = text
    .replace(/^\s*```[\s\S]*?^\s*```/gm, "")
    .replace(/^#+ .*$/gm, "");
  const links = [...prose.matchAll(/\[([^\]]*)\]\(([^)\s]+)\)/g)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    target: m[2],
  }));
  const seen = new Set<string>();
  const found: string[] = [];
  for (const m of prose.matchAll(/`([a-z-]+(?:\.[a-z-]+)*)(?::[^`]*)?`/g)) {
    if (!isSetting(m[1]) || IN_EVERY_FILE.includes(m[1])) continue;
    const entry = entries
      .filter((e) => m[1] === e || m[1].startsWith(`${e}.`))
      .sort((a, b) => b.length - a.length)[0];
    if (!entry || seen.has(entry)) continue;
    seen.add(entry);
    const target = `config/${entry.split(".")[0]}.md#${entry.replaceAll(".", "")}`;
    const linked = links.some(
      (l) => l.start < m.index && m.index < l.end && l.target.endsWith(target),
    );
    if (!linked) found.push(`${m[0]} does not link to ${target}`);
  }
  return found;
}

/** A heading's anchor, as the code host makes it. An underscore inside a
 * word stays, as in LUNAMILL_BOARD_TOKEN, and one that marks emphasis goes. */
export function headingSlug(text: string): string {
  return text
    .replace(/[`*]|(?<![\p{L}\p{N}_])_|_(?![\p{L}\p{N}_])/gu, "")
    .trim()
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[^\p{L}\p{N}_\- ]/gu, "")
    .replaceAll(" ", "-");
}

/** The anchors a page's headings give. A heading that repeats gets `-1`,
 * then `-2`, and a line in a fenced block is no heading. */
export function anchorsOf(text: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let inCode = false;
  for (const line of text.split("\n")) {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    const heading = inCode ? null : /^#+ (.*)/.exec(line);
    if (!heading) continue;
    const slug = headingSlug(heading[1]);
    const count = seen.get(slug) ?? 0;
    anchors.add(count === 0 ? slug : `${slug}-${count}`);
    seen.set(slug, count + 1);
  }
  return anchors;
}

/** The kind of tool to say in place of each product's name. */
const KINDS: Record<string, string> = {
  GitHub:
    '"the code host", "the ticket system", "the board", or "the cloud runner"',
  Claude: '"the coding agent"',
  Anthropic: '"the coding agent"',
  OpenSpec: '"the spec tool"',
  Jira: '"the ticket system"',
  Dependabot: '"a dependency bot"',
};

/** Pages that may name a product: the tools' own, the README a newcomer
 * reads for which tools, and the contributors' page. */
const NAMES_PRODUCTS = (page: string) =>
  page.startsWith("docs/integrations/") ||
  ["README.md", "docs/developing.md"].includes(page);

/** Each line of `page` whose prose names a product, with the kind to say
 * instead. Code, bare addresses, and the words of a link to an integration
 * page are not read, and neither is the table of secrets on the tokens
 * page. */
export function productNamesIn(page: string, text: string): string[] {
  if (NAMES_PRODUCTS(page)) return [];
  // A link's words, wrapped or not, give way to blank lines of the same
  // count, so each line keeps its number.
  const unlinked = text.replace(
    /\[([^\]]*)\]\(([^)\s]+)\)/g,
    (link, words: string, target: string) =>
      posix
        .normalize(posix.join(posix.dirname(page), target.split("#")[0]!))
        .startsWith("docs/integrations/")
        ? "\n".repeat(words.split("\n").length - 1)
        : link.replace(/\]\([^)]*\)$/, "]"),
  );
  const found: string[] = [];
  let inCode = false;
  let inSecrets = false;
  unlinked.split("\n").forEach((line, i) => {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      return;
    }
    if (inCode) return;
    if (/^## /.test(line))
      inSecrets =
        page === "docs/security/credentials.md" && line === "## Secrets";
    if (inSecrets) return;
    const prose = line.replace(/`[^`]*`/g, "").replace(/https?:\/\/\S+/g, "");
    for (const word of Object.keys(KINDS))
      if (new RegExp(`\\b${word}\\b`).test(prose))
        found.push(
          `${page}:${i + 1}: names ${word}. Say ${KINDS[word]}, or link its page under docs/integrations/.`,
        );
  });
  return found;
}

/** The folders under `docs/`, one for each section of the docs site. */
const SECTIONS = [
  "get-started",
  "workflow",
  "concepts",
  "reviews",
  "cloud",
  "usage",
  "security",
  "integrations",
  "maintain",
  "reference",
  "about",
];

/** A feature page: each page under `docs/reviews/` and `docs/cloud/` but
 * an overview, and the board and specs pages. */
const isFeaturePage = (page: string) =>
  (/^docs\/(reviews|cloud)\//.test(page) && !page.endsWith("README.md")) ||
  ["docs/workflow/board.md", "docs/concepts/specs.md"].includes(page);

/** A feature page's `##` headings, in order. */
const FEATURE_SHAPE = [
  "What you get",
  "What it needs",
  "Turn it on",
  "How it works",
  "Its config",
  "When something goes wrong",
  "Integrations",
];

/** An integration page's `##` headings, in order. "Limits that come from"
 * is followed by the tool's name. */
const INTEGRATION_SHAPE = [
  "What Lunamill uses it for",
  "You need",
  "Set it up",
  "What setup adds",
  "Tokens and secrets",
  "What Lunamill can and cannot do there",
  "Limits that come from",
  "When something goes wrong",
  "By hand",
];

/** What is wrong with the `##` headings of `page`, against `shape`: one
 * the shape lacks, or one out of its order. */
export function offShape(
  page: string,
  text: string,
  shape: string[],
  kind: string,
): string[] {
  const fenced = fencedLines(text);
  const headings = text
    .split(/\r?\n/)
    .filter((line, i) => !fenced[i] && line.startsWith("## "))
    .map((line) => line.slice(3));
  // Each heading is the shape's, in its order; one the page has nothing for
  // is left out.
  const matches = (h: string, s: string) =>
    s === "Limits that come from"
      ? h.startsWith("Limits that come from ")
      : h === s;
  let at = 0;
  const fits = headings.every((h) => {
    while (at < shape.length && !matches(h, shape[at]!)) at++;
    return at++ < shape.length;
  });
  return fits
    ? []
    : [
        `${page}: its ## headings are "${headings.join(", ")}"; ${kind} are "${shape.join(", ")}".`,
      ];
}

/** Each relative link in `text`, the text of `page`, that does not resolve:
 * to a file that `exists`, or to a heading among `anchorsFor` a page. */
export function brokenLinks(
  page: string,
  text: string,
  exists: (path: string) => boolean,
  anchorsFor: (path: string) => Set<string>,
): string[] {
  const found: string[] = [];
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:)/.test(target)) continue;
    const hash = target.indexOf("#");
    const path = hash < 0 ? target : target.slice(0, hash);
    const anchor = hash < 0 ? "" : target.slice(hash + 1);
    const file = path ? posix.normalize(posix.join(dirname(page), path)) : page;
    if (!exists(file)) found.push(`${page}: ${target}: no such file`);
    else if (anchor && file.endsWith(".md") && !anchorsFor(file).has(anchor))
      found.push(`${page}: ${target}: no such heading`);
  }
  return found;
}

describe("plannedCommands", () => {
  it("takes the rows whose last cell is Planned, without their arguments", () => {
    const cli = [
      "| Command | What | State |",
      "| `lunamill init` | Sets up | Planned |",
      "| `lunamill build N` | Builds | Built |",
      "| `lunamill poller --once` | A schedule | One pass | Planned |",
      "| `lunamill doctor` | Checks | Planned |",
    ].join("\n");
    expect(plannedCommands(cli)).toEqual([
      "lunamill init",
      "lunamill poller --once",
      "lunamill doctor",
    ]);
  });
});

describe("unmarked", () => {
  const planned = ["lunamill init", "lunamill poller --once"];

  it("finds a line of prose that names a planned command without the mark", () => {
    expect(unmarked("Run `lunamill init` first.", planned)).toEqual([
      "Run `lunamill init` first.",
    ]);
  });

  it("lets a line with the mark through", () => {
    expect(
      unmarked("*[Planned](x)*: run `lunamill init` first.", planned),
    ).toEqual([]);
  });

  it("reads a code block by the whole paragraph above it", () => {
    const text = [
      "_[Planned](x)_: a command that",
      "writes everything.",
      "",
      "```bash",
      "lunamill init",
      "```",
    ].join("\n");
    expect(unmarked(text, planned)).toEqual([]);
  });

  it("reads a code block by the nearest line of prose above it", () => {
    const block = (above: string) =>
      [above, "", "```bash", "lunamill init", "```"].join("\n");
    expect(unmarked(block("Then:"), planned)).toEqual(["lunamill init"]);
    expect(unmarked(block("*[Planned](x)*: then:"), planned)).toEqual([]);
  });

  it("reads a line of prose by the paragraph it sits in", () => {
    const wrapped = [
      "Until then, _[Planned](x):_",
      "`lunamill init` writes it for you.",
    ].join("\n");
    expect(unmarked(wrapped, planned)).toEqual([]);
    const apart = [
      "_[Planned](x):_ one thing.",
      "",
      "Run `lunamill init`.",
    ].join("\n");
    expect(unmarked(apart, planned)).toEqual(["Run `lunamill init`."]);
  });

  it("does not read a built command as the planned one it starts", () => {
    expect(unmarked("Run `lunamill poller` on your server.", planned)).toEqual(
      [],
    );
    expect(unmarked("Run `lunamill initialize`.", planned)).toEqual([]);
  });

  it("reads a section whose heading holds the mark as marked", () => {
    const text = [
      "## Getting a new version _[Planned](x)_",
      "",
      "Run `lunamill init` again.",
      "",
      "### Under it",
      "",
      "Run `lunamill init` then.",
      "",
      "## Something else",
      "",
      "Run `lunamill init` again.",
    ].join("\n");
    expect(unmarked(text, planned)).toEqual(["Run `lunamill init` again."]);
  });

  it("does not read words in prose as a command", () => {
    expect(unmarked("It reads a lunamill init for you.", planned)).toEqual([]);
  });

  it("reads a table row by a cell that starts with Planned", () => {
    expect(
      unmarked(
        "| `lunamill init` and more | Planned, not yet scheduled |",
        planned,
      ),
    ).toEqual([]);
    expect(unmarked("| `lunamill init` and more | Working |", planned)).toEqual(
      ["| `lunamill init` and more | Working |"],
    );
  });

  it("leaves `docs/cli.md`'s own rows to their last cell", () => {
    expect(
      unmarked("| `lunamill init` | Sets up | Planned |", planned, true),
    ).toEqual([]);
  });
});

describe("npxLines", () => {
  it("finds lunamill run through npx, in prose and in a code block", () => {
    const page = [
      "Run `npx --no-" + "install lunamill sync` in prose.",
      "```bash",
      "npx lunamill status",
      "lunamill doctor",
      "npx --no-install openspec validate",
      "```",
    ].join("\n");
    expect(npxLines(page)).toEqual([
      "Run `npx --no-" + "install lunamill sync` in prose.",
      "npx lunamill status",
    ]);
  });
});

describe("mistaggedTranscripts", () => {
  it("finds a prompt outside a console block, and a console block without one", () => {
    const page = [
      "```console",
      "$ lunamill sync",
      "wrote .lunamill/config.lock",
      "```",
      "",
      "```text",
      "$ lunamill status",
      "```",
      "",
      "```",
      "$ lunamill gate",
      "```",
      "",
      "```console",
      "✓ The config is valid.",
      "```",
      "",
      "```text",
      "✓ The config is valid.",
      "```",
    ].join("\n");
    expect(mistaggedTranscripts(page)).toEqual([
      "text: $ lunamill status",
      "(no tag): $ lunamill gate",
      "console: ✓ The config is valid.",
    ]);
  });
});

describe("untaggedAgentCommands", () => {
  it("finds a slash command in a block not tagged agent, and no other block", () => {
    const page = [
      "```text",
      "/lunamill-refine 12",
      "```",
      "",
      "```",
      "/lunamill-build 12",
      "```",
      "",
      "```agent",
      "/lunamill-address-review 15",
      "```",
      "",
      "```text",
      "✓ Opened acme/web#1",
      "```",
      "",
      "```bash",
      "lunamill gate",
      "```",
    ].join("\n");
    expect(untaggedAgentCommands(page)).toEqual([
      "text: /lunamill-refine 12",
      "(no tag): /lunamill-build 12",
    ]);
  });
});

describe("unlinkedSettings", () => {
  const entries = ["tickets", "tickets.columns", "pr-review", "rules"];

  it("finds a key named without a link to its entry", () => {
    expect(unlinkedSettings("Write `pr-review` there.", entries)).toEqual([
      "`pr-review` does not link to config/pr-review.md#pr-review",
    ]);
  });

  it("asks for the link at the first mention only", () => {
    const linked =
      "[`pr-review`](../reference/config/pr-review.md#pr-review) turns it on.";
    expect(
      unlinkedSettings(`${linked}\n\nDelete \`pr-review\` later.`, entries),
    ).toEqual([]);
    expect(
      unlinkedSettings(`Delete \`pr-review\` later.\n\n${linked}`, entries),
    ).toHaveLength(1);
  });

  it("takes a link whose words wrap around the key", () => {
    const text =
      "See [the commands under\n`pr-review`](config/pr-review.md#pr-review).";
    expect(unlinkedSettings(text, entries)).toEqual([]);
  });

  it("finds a link to another key's entry", () => {
    expect(
      unlinkedSettings("[`pr-review`](config/tickets.md#tickets)", entries),
    ).toHaveLength(1);
  });

  it("sends a path under a key to the longest entry it starts with", () => {
    const text = [
      "[`tickets.board: 7`](config/tickets.md#tickets) and",
      "[`tickets.columns.ready`](config/tickets.md#ticketscolumns).",
    ].join("\n");
    expect(unlinkedSettings(text, entries)).toEqual([]);
    expect(
      unlinkedSettings(
        "[`tickets.columns`](config/tickets.md#tickets)",
        entries,
      ),
    ).toHaveLength(1);
  });

  it("does not read a code block, a heading, or a name that is not a key", () => {
    const text = [
      "## Turning off `pr-review`",
      "",
      "```bash",
      "echo 'Write `pr-review` below.'",
      "```",
      "",
      "The label `spec`, and the file `rules.md`.",
    ].join("\n");
    expect(unlinkedSettings(text, entries)).toEqual([]);
  });
});

describe("headingSlug", () => {
  it("drops backticks and asterisks", () => {
    expect(headingSlug("Run `lunamill init` **once**")).toBe(
      "run-lunamill-init-once",
    );
  });

  it("keeps an underscore inside a word, and drops one that marks emphasis", () => {
    expect(headingSlug("`LUNAMILL_BOARD_TOKEN` _Planned_")).toBe(
      "lunamill_board_token-planned",
    );
  });

  it("keeps a link's words without its target", () => {
    expect(headingSlug("See [the board](workflow.md#the-board)")).toBe(
      "see-the-board",
    );
  });

  it("drops punctuation, and turns each space into a hyphen", () => {
    expect(headingSlug("1. Install: what's next?")).toBe(
      "1-install-whats-next",
    );
  });

  it("keeps a letter that is not ASCII", () => {
    expect(headingSlug("Café prices")).toBe("café-prices");
  });
});

describe("anchorsOf", () => {
  it("gives every heading's slug, at any level", () => {
    expect(anchorsOf("# One\n\ntext\n\n### Two three\n")).toEqual(
      new Set(["one", "two-three"]),
    );
  });

  it("takes no anchor from a line in a fenced block", () => {
    const text = ["# Real", "```yaml", "# a comment", "```", "## Also real"];

    expect(anchorsOf(text.join("\n"))).toEqual(new Set(["real", "also-real"]));
  });

  it("numbers a heading that repeats", () => {
    expect(anchorsOf("## Setup\n## Setup\n## Setup\n")).toEqual(
      new Set(["setup", "setup-1", "setup-2"]),
    );
  });
});

describe("offShape", () => {
  const shape = ["What you get", "How it works", "Integrations"];
  const page = (...h: string[]) => h.map((x) => `## ${x}\n\ntext\n`).join("\n");

  it("lets a page leave out a heading it has nothing for", () => {
    expect(
      offShape("p", page("What you get", "Integrations"), shape, "k"),
    ).toEqual([]);
  });

  it("finds a heading out of order, or one the shape doesn't have", () => {
    expect(
      offShape("p", page("How it works", "What you get"), shape, "k"),
    ).toHaveLength(1);
    expect(
      offShape("p", page("What you get", "Something else"), shape, "k"),
    ).toHaveLength(1);
  });
});

describe("brokenLinks", () => {
  const files: Record<string, string> = {
    "README.md": "# Readme\n",
    "docs/a.md": "# A\n## Part one\n",
    "docs/github/b.md": "# B\n",
    "settings.schema.json": "{}",
  };
  const broken = (page: string, text: string) =>
    brokenLinks(
      page,
      text,
      (path) => path in files,
      (path) => anchorsOf(files[path]!),
    );

  it("finds a link to a file that is not there, from the page's own folder", () => {
    expect(broken("docs/github/b.md", "[a](../a.md) and [c](c.md)")).toEqual([
      "docs/github/b.md: c.md: no such file",
    ]);
  });

  it("finds a link to a heading its page does not have", () => {
    expect(
      broken(
        "README.md",
        "[one](docs/a.md#part-one) [two](docs/a.md#part-two)",
      ),
    ).toEqual(["README.md: docs/a.md#part-two: no such heading"]);
  });

  it("reads a link that is an anchor alone against its own page", () => {
    expect(broken("docs/a.md", "[up](#a) and [down](#nowhere)")).toEqual([
      "docs/a.md: #nowhere: no such heading",
    ]);
  });

  it("skips a link to another site, and a mail address", () => {
    const text = "[x](https://example.com/a.md#b) [y](mailto:a@example.com)";

    expect(broken("README.md", text)).toEqual([]);
  });

  it("checks no anchor on a file that is not a page", () => {
    expect(broken("README.md", "[s](settings.schema.json#nowhere)")).toEqual(
      [],
    );
  });
});

/** Each line of `text` that names a setting by its old name: in backticks,
 * alone or before a `.` or `[`, as a key of a YAML block, or as the old
 * command. */
export function oldNames(text: string, page = ""): string[] {
  // A config page names its own keys without the parent, as `commands.md`
  // names `before-commit` and `merge.md` names `approval-policies`.
  const parent = /config\/([^/]+)\.md$/.exec(page)?.[1];
  const escaped = Object.keys(MOVED_KEYS)
    .filter(
      (old) =>
        old !== "before-commit" && MOVED_KEYS[old] !== `${parent}.${old}`,
    )
    .map((k) => k.replace(/[.]/g, "\\."));
  const named = new RegExp(`\`(${escaped.join("|")})(?=[\`.[])`);
  const lines = text.split("\n");
  const found = lines
    .map((line, i) => [i, line] as const)
    .filter(
      ([, line]) => named.test(line) || /lunamill build-setup\b/.test(line),
    )
    .map(([i, line]) => `${i + 1}: ${line.trim()}`);
  // A YAML block, at whatever depth a list item puts it.
  for (let i = 0; i < lines.length; i++) {
    const open = /^(\s*)```ya?ml\s*$/.exec(lines[i]!);
    if (!open) continue;
    const end = lines.findIndex((l, j) => j > i && /^\s*```\s*$/.test(l));
    if (end < 0) break;
    const body = lines
      .slice(i + 1, end)
      .map((l) => l.slice(open[1]!.length))
      .join("\n");
    let raw: unknown;
    try {
      raw = load(body);
    } catch {
      raw = null;
    }
    for (const [old] of movesIn(raw)) found.push(`${i + 2}: ${old}:`);
    i = end;
  }
  return found;
}

describe("oldNames", () => {
  it.each([
    "Set `auto-merge.allow` first.",
    "See [`builds.hosts`](x.md).",
    "The `approval-policies[0].name` must be set.",
    "Run `lunamill build-setup --dry-run`.",
    "```yaml\nauto-merge:\n  allow: [docs/**]\n```",
    "- It:\n\n  ```yaml\n  rules:\n    review-rounds: 3\n  ```",
  ])("finds the old name in %j", (text) => {
    expect(oldNames(text)).toHaveLength(1);
  });

  it.each([
    "Run `lunamill approval-policies check`.",
    "It is in `.lunamill/approval-policies/licenses`.",
    "See [PRs that merge themselves](../reviews/auto-merge.md).",
    "Store `LUNAMILL_AUTOMERGE_TOKEN`.",
    "Then `gate`, `before-commit`, and `relock`.",
    "GitHub turns auto-merge on.",
    "Set `merge.automatic.allow` and `cloud.allowed-hosts`.",
    "```yaml\nmerge:\n  automatic:\n    allow: [docs/**]\n```",
  ])("finds nothing in %j", (text) => {
    expect(oldNames(text)).toEqual([]);
  });

  it("reads a settings page's own key without its parent", () => {
    const row = "| `approval-policies` | The checks |";
    expect(oldNames(row)).toHaveLength(1);
    expect(oldNames(row, "docs/reference/config/merge.md")).toEqual([]);
  });
});

/** Each line of a page that names one of Lunamill's files where a release
 * before 0.2.0 kept it. The update page's section on the move names each
 * one, and its table of what goes wrong may quote a line an older Lunamill
 * prints. */
function oldPaths(text: string, page: string): string[] {
  const old =
    /\.claude\/(lunamill\.(yaml|lock|choices\.yaml)|lunamill\/|change-types\.md|approval-policies)/;
  const quoted = (line: string) =>
    [...line.matchAll(/`[^`]*`/g)].every(
      (m) => !old.test(m[0]) || /\b(yet|missing)\b/.test(m[0]),
    ) && !old.test(line.replace(/`[^`]*`/g, ""));
  let section = "";
  return text.split("\n").flatMap((line, i) => {
    if (line.startsWith("## ")) section = line.slice(3);
    if (!old.test(line)) return [];
    const allowed =
      page === "docs/maintain/updating.md" &&
      (section === "Lunamill's files moved in 0.2.0" ||
        (section === "When something goes wrong" && quoted(line)));
    return allowed ? [] : [`${i + 1}: ${line.trim()}`];
  });
}

describe("oldPaths", () => {
  const MOVED = "## Lunamill's files moved in 0.2.0\n";
  it("finds an old path on any page", () => {
    expect(oldPaths("Edit `.claude/lunamill.yaml`.", "docs/x.md")).toHaveLength(
      1,
    );
  });
  it("finds one the update page's table names outside a quoted message", () => {
    expect(
      oldPaths(
        "## When something goes wrong\n| Edit `.claude/lunamill.yaml` | x |",
        "docs/maintain/updating.md",
      ),
    ).toHaveLength(1);
  });

  it("lets the update page's section on the move name each old path", () => {
    expect(
      oldPaths(
        `${MOVED}| \`.claude/lunamill.yaml\` | x |`,
        "docs/maintain/updating.md",
      ),
    ).toEqual([]);
  });
  it("lets the update page quote what an older Lunamill prints", () => {
    expect(
      oldPaths(
        `${MOVED}Its log says \`no .claude/lunamill.lock on main yet\`.`,
        "docs/maintain/updating.md",
      ),
    ).toEqual([]);
  });
});

describe("the docs", () => {
  it("name each of Lunamill's files by its path under .lunamill/", () => {
    expect(
      pages().flatMap((page) =>
        oldPaths(read(page), page).map((line) => `${page}:${line}`),
      ),
    ).toEqual([]);
  });

  it("name no setting by its old name", () => {
    expect(
      pages().flatMap((page) =>
        oldNames(read(page), page).map((line) => `${page}:${line}`),
      ),
    ).toEqual([]);
  });

  const planned = plannedCommands(`${read(CLI)}\n${read(CLI_INTERNAL)}`);

  it("read the commands pages' tables, so a row marked Planned there would be found", () => {
    const text = read(CLI_INTERNAL);
    const row = text
      .split("\n")
      .find((line) => line.startsWith("| `lunamill poller --once`"))!;
    const marked = text.replace(
      row,
      row.replace(/Built(\s*)\|$/, "Planned$1|"),
    );

    expect(plannedCommands(marked)).toEqual(
      expect.arrayContaining(["lunamill poller --once"]),
    );
  });

  it("say how the workflows install a private npm package, and no longer mark it Planned", () => {
    expect(anchorsOf(read("docs/integrations/private-npm.md"))).toContain(
      "private-npm-packages",
    );
    for (const page of [
      "docs/concepts/presets.md",
      "docs/about/limitations.md",
    ]) {
      const lines = read(page).split("\n");
      const near = lines.filter(
        (l, i) =>
          /Planned/.test(l) &&
          lines
            .slice(Math.max(0, i - 3), i + 4)
            .some((x) => /private/i.test(x)),
      );
      expect(near, page).toEqual([]);
    }
  });

  it("mark every use of a planned command", () => {
    const found = pages().flatMap((page) =>
      unmarked(read(page), planned, page === CLI || page === CLI_INTERNAL).map(
        (line) => `${page}: ${line}`,
      ),
    );
    expect(found).toEqual([]);
  });

  it("give every settings key but the two in every file an entry", () => {
    expect(settingsEntries(settingsText())).toEqual(
      expect.arrayContaining(
        SETTINGS_KEYS[""].filter((key) => !IN_EVERY_FILE.includes(key)),
      ),
    );
  });

  it("list every settings key under Every key, telemetry marked early access", () => {
    const rows = [
      ...sectionOf(read(`${SETTINGS}/README.md`), "## Every key").matchAll(
        /^\| \[`([^`]+)`\]\(\1\.md\) +\| (.+?) +\|$/gm,
      ),
    ].map(([, key, sets]) => [key!, sets!] as const);

    expect(rows.map(([key]) => key).sort()).toEqual(
      SETTINGS_KEYS[""].filter((key) => !IN_EVERY_FILE.includes(key)).sort(),
    );
    expect(new Map(rows).get("telemetry")).toMatch(/\. Early access$/);
  });

  it("link a settings key to its entry where a page first names it", () => {
    const entries = settingsEntries(settingsText());
    const found = pages()
      .filter((page) => !page.startsWith(`${SETTINGS}/`))
      .flatMap((page) =>
        unlinkedSettings(read(page), entries).map((line) => `${page}: ${line}`),
      );
    expect(found).toEqual([]);
  });

  it("list each look of the printer's table, in its order, and what it is drawn as", () => {
    const text = readFileSync("docs/developing.md", "utf8");
    const rows = [
      ...text.matchAll(/^ {2}\| `(\w+)` +\| ([A-Z][a-z ]+?) +\|/gm),
    ].map((m) => [m[1], m[2]!.toLowerCase().split(" ")]);
    const drawn = { underline: "underlined" } as Record<string, string>;
    expect(rows).toEqual(
      Object.entries(LOOKS).map(([role, codes]) => [
        role,
        codes.map((c) => drawn[c] ?? c),
      ]),
    );
  });

  it("name the command lunamill, never through npx", () => {
    const found = pages().flatMap((page) =>
      npxLines(read(page)).map((line) => `${page}: ${line}`),
    );
    expect(found).toEqual([]);
  });

  it("tag a block with a $ prompt console, and only such a block", () => {
    const found = pages().flatMap((page) =>
      mistaggedTranscripts(read(page)).map((block) => `${page}: ${block}`),
    );
    expect(found).toEqual([]);
  });

  it("tag a block that holds a /lunamill- command agent", () => {
    const found = pages().flatMap((page) =>
      untaggedAgentCommands(read(page)).map((block) => `${page}: ${block}`),
    );
    expect(found).toEqual([]);
  });

  it("link only to files and headings that are there", () => {
    const exists = (path: string) => existsSync(join(PACKAGE, path));
    const found = pages().flatMap((page) =>
      brokenLinks(page, read(page), exists, (path) => anchorsOf(read(path))),
    );
    expect(found).toEqual([]);
  });

  it("list pr uncovered under Pull requests, with what it prints and both defaults", () => {
    const section = read(CLI_INTERNAL)
      .split(/^## /m)
      .find((part) => part.startsWith("Pull requests"));
    const row = section
      ?.split("\n")
      .find((line) =>
        line.startsWith("| `lunamill pr uncovered [BASE] [LCOV]`"),
      );

    for (const said of [
      "`MISS`",
      "`PART`",
      "default branch",
      "`coverage/lcov.info`",
    ])
      expect(row).toContain(said);
  });

  it("say a session left its draft for you to mark ready under Waiting on you, wherever it ran", () => {
    const paragraph = read("docs/workflow/status.md")
      .split("\n\n")
      .find((p) => p.startsWith("**Waiting on you**"))
      ?.replace(/\s+/g, " ");

    expect(paragraph).toContain(
      "or a session left its pull request a draft for you to mark ready. For that draft, the line under the ticket says `draft`. For the others, the ticket's last comment says which.",
    );
    expect(paragraph).not.toContain("a build in the cloud");
  });

  it("list pr draft right after pr ready, and say what --draft does on pr open", () => {
    const rows = read(CLI_INTERNAL).split("\n");
    const row = (command: string) =>
      rows.findIndex((line) => line.startsWith(`| \`lunamill pr ${command}`));

    expect(row("draft N`")).toBe(row("ready N`") + 1);
    expect(rows[row("draft N`")]).toContain(
      'Leaves a draft for its owner to mark ready, so its ticket shows "Waiting on you"',
    );
    expect(rows[row("open ")]).toContain(
      "`--draft` leaves it for its owner to mark ready",
    );
  });

  it("give every table a header row with words in it", () => {
    const found = pages().flatMap((page) => {
      const lines = read(page).split("\n");
      return lines.flatMap((line, i) =>
        /^\|[\s|:-]*-{3}[\s|:-]*\|$/.test(line) &&
        /^\|[\s|]*\|$/.test(lines[i - 1] ?? "")
          ? [`${page}:${i}: ${lines[i - 1]!.trim()}`]
          : [],
      );
    });
    expect(found).toEqual([]);
  });

  it("ship the workflows a session runs in, which read either credential init can store", () => {
    const written = load(
      factoryWorkflow({
        version: "1.0.0",
        branch: "main",
        parts: ["review"],
        pollMinutes: null,
        ref: (key) => key,
        minutes: { ...SESSION_MINUTES },
        overrideLabel: "verdict-override",
        policyLabel: "policy-override",
        secrets: [],
      }),
    ) as { jobs: { lunamill: { secrets: Record<string, string> } } };
    expect(written.jobs.lunamill.secrets).toMatchObject({
      "claude-token": "${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}",
      "claude-api-key": "${{ secrets.ANTHROPIC_API_KEY }}",
    });
    for (const file of ["run.yml", "session.yml"]) {
      const text = read(`.github/workflows/${file}`);
      expect(text, file).toContain("secrets.claude-token");
      expect(text, file).toContain("secrets.claude-api-key");
    }
  });

  it("carry no banner saying the pages are not built", () => {
    const found = pages().filter((page) =>
      read(page).includes("Not built yet"),
    );
    expect(found).toEqual([]);
  });
});

/** The part of a page under `heading`, written as its line is, up to the
 * next heading at its level or above. A line in a fenced block is no
 * heading. Empty when the page has no such heading. */
function sectionOf(text: string, heading: string): string {
  const level = /^#+/.exec(heading)![0].length;
  const kept: string[] = [];
  let inCode = false;
  let inside = false;
  for (const line of text.split("\n")) {
    if (line.trim().startsWith("```")) inCode = !inCode;
    const at = inCode ? null : /^(#+) /.exec(line);
    if (at && inside && at[1].length <= level) break;
    if (inside) kept.push(line);
    if (at && line === heading) inside = true;
  }
  return kept.join("\n");
}

/** Text with each run of white space made one space, so a phrase is found
 * across the end of a line. */
const flat = (text: string) => text.replace(/\s+/g, " ");

/** The cells of each table row in `text`. */
const rows = (text: string) =>
  text
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );

describe("the docs on label names", () => {
  it("name no pull request label by its old name", () => {
    const old = /merge: automatic|merge: manual|verdict: override/;
    const found = pages().filter((page) => old.test(read(page)));
    expect(found).toEqual([]);
  });

  it("give tickets.labels and code-host.labels an entry each", () => {
    expect([...anchorsOf(settingsText())]).toEqual(
      expect.arrayContaining(["ticketslabels", "code-hostlabels"]),
    );
  });
});

describe("the shortest file on the settings page", () => {
  it("shows every required setting, a board's among them", () => {
    const text = read(`${SETTINGS}/README.md`);
    const shortest = text.slice(
      text.indexOf("## The shortest file"),
      text.indexOf("## The settings most repositories change"),
    );
    for (const key of [
      "version: 1",
      "repository:",
      'branch-name: "{ticket}"',
      "gate:",
      "board:",
      "backlog:",
      "refining:",
      "ready:",
      "building:",
      "review:",
      "done:",
    ])
      expect(shortest).toContain(key);
  });
});

// What the docs say about settings version 2: its commands, its spec check,
// its plugins by phase, and the commands that came with it.
describe("the docs, for settings version 2", () => {
  const configuration = settingsText();
  const entries = settingsEntries(configuration);
  const plugins = read("docs/concepts/plugins.md");

  it.each(SETTINGS_KEYS.commands)(
    "give commands.%s an entry on its settings page",
    (key) => {
      expect(entries).toContain(`commands.${key}`);
    },
  );

  it("give specs.check an entry on its settings page that states its default", () => {
    const entry = sectionOf(configuration, "## `specs.check`");

    expect(entry).toContain("**Default:**");
    expect(entry).toContain(BUILT.specs.openspec!);
  });

  it.each(PHASES)(
    "give the plugins of the %s phase an entry on its settings page",
    (phase) => {
      expect(entries).toContain(`plugins.${phase}`);
    },
  );

  it.each(ROLES)(
    "say on the plugins settings page what the %s role takes, one or a list, with files or labels, and what is used when it is left out",
    (role) => {
      const shape = ROLE_SHAPE[role];
      const row = rows(sectionOf(configuration, "# `plugins`")).find(
        ([key]) => key === `\`${shape.phase}.${shape.key}\``,
      );

      expect(row).toBeDefined();
      const [, takes, count, filter, leftOut] = row!;
      expect(takes.toLowerCase()).toContain(shape.kind);
      expect(/list/i.test(count)).toBe(shape.list);
      expect(filter.includes("`files`")).toBe(shape.files !== "none");
      expect(filter.includes("`labels`")).toBe(shape.labels !== "none");
      expect(leftOut).not.toBe("");
    },
  );

  it("show whole settings files on the settings pages that are version 1", () => {
    const whole = [...configuration.matchAll(/^```yaml\n([\s\S]*?)^```/gm)]
      .map((m) => m[1])
      .filter((file) => /^repository:/m.test(file));

    expect(whole.length).toBeGreaterThanOrEqual(4);
    for (const file of whole)
      expect(parseSettings(load(file), () => true).version).toBe(1);
  });

  it("say version 1 in every settings example", () => {
    const versions = pages().flatMap((page) => {
      const text = read(page);
      return [...text.matchAll(/^\s*```ya?ml\n([\s\S]*?)^\s*```/gm)].flatMap(
        (block) =>
          [...block[1].matchAll(/^\s*version:\s*(\S+)/gm)].map(
            (v) => `${page}: ${v[1]}`,
          ),
      );
    });

    expect(versions.length).toBeGreaterThanOrEqual(5);
    expect(versions.filter((v) => !v.endsWith(": 1"))).toEqual([]);
  });

  it.each(ROLES)(
    "give the %s role a table in docs/concepts/plugins.md of when it is called, what it is handed, what it returns, and what happens next",
    (role) => {
      const steps = rows(sectionOf(plugins, `### \`${role}\``)).map(
        ([step]) => step,
      );

      expect(steps).toEqual(
        expect.arrayContaining([
          "**Called**",
          "**Handed**",
          "**Returns**",
          "**Then**",
        ]),
      );
    },
  );

  it.each([
    ["refiner", "What a refiner must deliver"],
    ["refiner", '"Refining: this repository" in `CLAUDE.md`'],
    ["prover", "What a prover must report"],
    ["test-reviewer", "is the whole list"],
    ["resolver", "from your default branch's copy"],
    ["builder", "Reviewers still run after a builder"],
  ])("say in docs/concepts/plugins.md, under the %s role: %s", (role, said) => {
    expect(flat(sectionOf(plugins, `### \`${role}\``))).toContain(said);
  });

  it.each([
    "lunamill gate",
    "lunamill test-one",
    "lunamill end-to-end",
    "lunamill specs check",
    "lunamill default-branch",
    "lunamill preset add",
    "lunamill preset remove",
    "lunamill preset choices",
    "lunamill preset choose",
    "lunamill preset check",
    "lunamill preset changes",
  ])("give %s a row in docs/cli.md", (command) => {
    const named = read(CLI)
      .split("\n")
      .filter(
        (line) =>
          line.startsWith(`| \`${command}\``) ||
          line.startsWith(`| \`${command} `),
      );

    expect(named).toHaveLength(1);
  });

  it("name --check in the commands' row for lunamill ticket refined", () => {
    const row = read(CLI_INTERNAL)
      .split("\n")
      .find((line) => line.startsWith("| `lunamill ticket refined N`"));

    expect(row).toContain("`--check`");
  });

  it("list no Lunamill migrate under What is built in docs/developing.md", () => {
    const built = sectionOf(read("docs/developing.md"), "## What is built");

    expect(built).toContain("| Part ");
    expect(built).not.toContain("Lunamill migrate");
  });

  const ORDER = "The order of the workflow is fixed";
  it.each([
    [
      "docs/about/design.md's section on the fixed order",
      () => flat(sectionOf(read("docs/about/design.md"), `## ${ORDER}`)),
    ],
    [
      "docs/about/limitations.md's line on the fixed order",
      () => {
        const lines = read("docs/about/limitations.md").split("\n");
        const at = lines.findIndex((l) => l.startsWith(`- **${ORDER}.**`));
        return flat(paragraphs(lines)[at] ?? "");
      },
    ],
  ])(
    "say in %s which steps a plugin can replace, and that the states and their order cannot change",
    (_, text) => {
      const said = text();

      for (const step of ["refined", "built", "proved", "conflict"])
        expect(said).toMatch(new RegExp(`plugin.* ${step}\\b`));
      expect(said).toContain("six states");
      expect(said).toMatch(/cannot (reorder|change)/);
    },
  );

  it("do not say in docs/about/limitations.md that a build assumes main", () => {
    expect(flat(read("docs/about/limitations.md"))).not.toMatch(
      /\bassum\w*\b[^.]*\bmain\b/i,
    );
  });

  it("tell a new user in the quick start to set commands.gate before the first build", () => {
    const page = read("docs/get-started/quick-start.md");
    const gate = page.indexOf(
      "[`commands.gate`](../reference/config/commands.md#commandsgate)",
    );
    const build = page.search(/^## \d+\. Build it$/m);

    expect(gate).toBeGreaterThan(-1);
    expect(build).toBeGreaterThan(gate);
  });
});

describe("the docs on spec tools", () => {
  /** A section with its line breaks read as spaces, so a re-wrap of the
   * prose changes nothing. */
  const flat = (page: string, heading: string) =>
    sectionOf(read(page), heading).replace(/\s+/g, " ");

  it("list the four spec commands on the CLI page, and not change-name", () => {
    const cli = flat(CLI, "## Your repository's commands");
    for (const command of ["list", "new N", "check", "finish N"])
      expect(cli).toContain(`| \`lunamill specs ${command}\``);
    expect(cli).toContain(
      "`- No spec tool (specs: none): each ticket holds its own spec.`",
    );
    expect(read(CLI) + read(CLI_INTERNAL)).not.toContain("change-name");
  });

  it("say on the specs settings page that init asks, and installs OpenSpec", () => {
    const specs = flat(settingsPage("specs"), "# `specs`");
    expect(specs).toContain('"Which spec tool do you use?"');
    expect(specs).toContain("`npm install --save-dev @fission-ai/openspec`");
    expect(specs).toContain("specs: none");
  });

  it("give every visible change a Spec, a design, and tasks, whatever the tool", () => {
    const workflow = flat(
      "docs/concepts/specs.md",
      "### A change your users will see",
    );
    for (const part of ["- **Spec:**", "- **Design:**", "- **Tasks:**"])
      expect(workflow).toContain(part);
    expect(workflow).not.toContain("acceptance criteria are the whole spec");
  });

  it("say on the setup page what to answer init's spec tool question, and when it is skipped", () => {
    const setup = sectionOf(
      read("docs/get-started/repository.md"),
      "## Run `lunamill init`",
    );
    const row = rows(setup).find(
      ([question]) => question === "Which spec tool you use",
    );
    expect(row?.[2]).toContain("Choose None");
    expect(row?.[2]).toContain("[`specs`](../reference/config/specs.md#specs)");
    expect(setup.replace(/\s+/g, " ")).toContain(
      "skips any that a preset or your config already answers",
    );
  });

  it("say what another spec tool takes, and how the glossary reads Spec", () => {
    const developing = read("docs/developing.md");
    expect(developing).toContain("## Adding a spec tool");
    expect(developing).toMatch(
      /\| Another spec tool, such as Spec Kit +\| Not planned\. An adapter under `src\/specs\/` adds one/,
    );
    expect(read("docs/reference/glossary.md").replace(/\s+/g, " ")).toContain(
      'gets a Spec section of "When this, then that" lines in its ticket',
    );
  });
});

describe("the docs on an organization's branch names", () => {
  const flatly = (page: string, heading: string) =>
    flat(sectionOf(read(page), heading));

  it("say that init --org asks for the pattern, where it is kept, and that a repository's setup does not ask", () => {
    const setup = flatly(
      "docs/get-started/organization.md",
      "## Set an organization up, once",
    );
    expect(setup).toContain(
      "The answer goes in the preset, as [`code-host.branch-name`](../reference/config/code-host.md#code-host), so a developer setting up a repository is not asked.",
    );
    expect(setup).toContain(
      "Under [`code-host`](../reference/config/code-host.md#code-host) it holds the pattern builds name their branches by.",
    );
    expect(flatly(settingsPage("code-host"), "# `code-host`")).toContain(
      "in an organization `lunamill init --org` asks for it once and writes it in the preset.",
    );
  });
});

describe("the docs on Lunamill's own approval policy", () => {
  const flatly = (page: string, heading: string) =>
    flat(sectionOf(read(page), heading));

  it("name the example of a script and an agent together raw-sql, so copying it can't replace credentials", () => {
    const agent = sectionOf(
      read("docs/reviews/approval-policies.md"),
      "### Checking with an agent",
    );
    expect(agent).toContain("  - name: raw-sql\n");
    expect(agent).not.toContain("name: credentials");
  });

  it("say in the settings that Lunamill adds credentials, which off: true turns off", () => {
    const section = flatly(
      settingsPage("merge"),
      "## `merge.approval-policies`",
    );
    expect(section).toContain(
      "Lunamill adds one policy of its own, `credentials`** ([Lunamill's own policy](../../reviews/credentials-policy.md#lunamills-own-policy)). To turn it off:",
    );
    expect(section).toContain("- name: credentials off: true");
  });

  it("say what lunamill-refine writes for a ticket that names a new credential", () => {
    expect(flatly("docs/workflow/refine.md", "## `lunamill-refine`")).toContain(
      "`missing: ## Threats, since the ticket names a credential this repository does not have: DEPLOY_TOKEN`",
    );
  });

  it("give the rule's measured counts", () => {
    expect(
      flatly("docs/reviews/credentials-policy.md", "### What it reads"),
    ).toContain(
      "In two repositories that use Lunamill, it picked 31 of 259 merged changes, about 1 in 8.",
    );
  });
});

describe("the docs on run.yml's groups", () => {
  const workflow = (file: string) =>
    load(read(`.github/workflows/${file}`)) as {
      jobs: Record<string, { name: string; uses?: string }>;
    };
  const run = workflow("run.yml");
  /** The reference page's table of groups, by its first cell. */
  const table = Object.fromEntries(
    rows(
      sectionOf(read("docs/integrations/github-actions.md"), "#### The jobs"),
    )
      .filter(([group]) => group === "None" || group?.startsWith("`"))
      .map(([group, jobs]) => [group!.replaceAll("`", ""), flat(jobs!)]),
  );

  it("name each job of a group in its row, by the name its row in the checks shows", () => {
    const called = Object.values(run.jobs).filter((job) =>
      job.uses?.startsWith("./.github/workflows/run-"),
    );
    expect(Object.keys(table)).toEqual([
      "None",
      ...called.map((job) => job.name),
    ]);
    for (const call of called)
      for (const job of Object.values(
        workflow(call.uses!.slice("./.github/workflows/".length)).jobs,
      ))
        expect(table[call.name], call.name).toContain(job.name);
    for (const job of Object.values(run.jobs).filter(
      (j) => !called.includes(j),
    ))
      expect(table.None).toContain(job.name);
  });
});

describe("the pages the commands print", () => {
  it.each(Object.entries(DOCS_PAGES))(
    "has the page and the heading %s names",
    (_, address) => {
      const [page, anchor] = address.split("#") as [string, string?];
      expect(existsSync(join(PACKAGE, "docs", page))).toBe(true);
      if (anchor)
        expect([...anchorsOf(read(`docs/${page}`))]).toContain(anchor);
    },
  );
});

describe("the README", () => {
  const readme = read("README.md");

  it("says who Lunamill is for, warns it is early, installs it, and links to the docs site, in that order", () => {
    const headings = readme.split("\n").filter((line) => line.startsWith("#"));
    expect(headings).toEqual([
      "# Lunamill",
      "## Install",
      "## Next",
      "## License",
    ]);
    const lead = readme.slice(0, readme.indexOf("## Install"));
    expect(lead.indexOf("For a developer")).toBeLessThan(
      lead.indexOf("**Early, and not yet for general use.**"),
    );
    expect(sectionOf(readme, "## Install")).toContain(INSTALL_COMMAND);
    const next = sectionOf(readme, "## Next");
    for (const link of [
      "](https://www.lunamill.ai)",
      "](https://www.lunamill.ai/docs/get-started/quick-start)",
      "](docs/developing.md)",
    ])
      expect(next).toContain(link);
  });

  it("links only to pages and headings the docs site has", () => {
    const links = [
      ...readme.matchAll(/\]\(https:\/\/www\.lunamill\.ai([^)]*)\)/g),
    ].map((match) => match[1]!);
    expect(links.length).toBeGreaterThan(1);
    for (const link of links.filter((link) => link !== "")) {
      const [path, anchor] = link.split("#") as [string, string?];
      expect(path, link).toMatch(/^\/docs\/./);
      const page = [`${path.slice(1)}.md`, `${path.slice(1)}/README.md`].find(
        (file) => existsSync(join(PACKAGE, file)),
      );
      expect(page, link).toBeDefined();
      if (anchor) expect([...anchorsOf(read(page!))], link).toContain(anchor);
    }
  });

  it("is 200 to 300 words", () => {
    const words = readme.split(/\s+/).filter(Boolean).length;
    expect(words).toBeGreaterThanOrEqual(200);
    expect(words).toBeLessThanOrEqual(300);
  });
});

describe("productNamesIn", () => {
  const page = "docs/workflow/board.md";

  it("finds a product named in prose, with the kind to say instead", () => {
    expect(productNamesIn(page, "Sessions run in Claude Code.")).toEqual([
      'docs/workflow/board.md:1: names Claude. Say "the coding agent", or link its page under docs/integrations/.',
    ]);
  });

  it("reads a heading", () => {
    expect(
      productNamesIn(page, "## When the GitHub token expires"),
    ).toHaveLength(1);
  });

  it("matches the name as it is written, so CLAUDE.md is not Claude", () => {
    expect(
      productNamesIn(page, "One line in CLAUDE.md imports the rules."),
    ).toEqual([]);
  });

  it("leaves code alone, in a block or in backticks", () => {
    const text = "Run `gh auth status`.\n\n```text\nSigned in to GitHub\n```\n";
    expect(productNamesIn(page, text)).toEqual([]);
  });

  it("leaves a bare address alone", () => {
    expect(
      productNamesIn(page, "See https://example.com/guides/GitHub-Actions."),
    ).toEqual([]);
  });

  it("leaves the words of a link to an integration page, wrapped or not, and keeps line numbers", () => {
    const text = [
      "- [GitHub Projects](../integrations/github-projects.md)",
      "- [the GitHub",
      "  page](../integrations/github.md)",
      "Then GitHub.",
    ].join("\n");
    expect(productNamesIn(page, text)).toEqual([
      expect.stringMatching(/^docs\/workflow\/board\.md:4: names GitHub/),
    ]);
  });

  it("reads the words of any other link", () => {
    expect(
      productNamesIn(page, "[GitHub's docs](https://docs.github.com/x)"),
    ).toHaveLength(1);
  });

  it("skips the pages that name products, and the table of secrets", () => {
    expect(productNamesIn("docs/integrations/github.md", "GitHub")).toEqual([]);
    expect(productNamesIn("README.md", "GitHub")).toEqual([]);
    expect(
      productNamesIn(
        "docs/security/credentials.md",
        "## Secrets\n\nThe GitHub tokens.\n\n## The file\n\nGitHub.",
      ),
    ).toEqual([expect.stringMatching(/credentials\.md:7: names GitHub/)]);
  });
});

describe("the docs, naming tools and on their shapes", () => {
  it("name the kind of tool outside Integrations", () => {
    expect(pages().flatMap((page) => productNamesIn(page, read(page)))).toEqual(
      [],
    );
  });

  it("keep developing.md and the eleven sections' folders under docs/, and nothing else", () => {
    expect(readdirSync(join(PACKAGE, "docs")).sort()).toEqual(
      [...SECTIONS, "developing.md"].sort(),
    );
  });

  it("put each feature page on its shape", () => {
    const found = pages()
      .filter(isFeaturePage)
      .flatMap((p) => offShape(p, read(p), FEATURE_SHAPE, "a feature page's"));
    expect(found).toEqual([]);
  });

  it("put each integration page on its shape", () => {
    const found = pages()
      .filter(
        (p) => p.startsWith("docs/integrations/") && !p.endsWith("README.md"),
      )
      .flatMap((p) =>
        offShape(p, read(p), INTEGRATION_SHAPE, "an integration page's"),
      );
    expect(found).toEqual([]);
  });
});

describe("the docs' sections", () => {
  it("title each page as the sections list it", () => {
    const titles: Record<string, string> = {
      "docs/get-started/where-to-start.md": "Where to start",
      "docs/get-started/commands.md": "Your commands",
      "docs/get-started/monorepo.md": "A monorepo",
      "docs/workflow/README.md": "The workflow",
      "docs/workflow/board.md": "Board",
      "docs/concepts/README.md": "How Lunamill fits your repository",
      "docs/concepts/plugins.md": "Plugins",
      "docs/concepts/presets.md": "Presets",
      "docs/concepts/specs.md": "Specs",
      "docs/reviews/automated-review.md": "Automated PR review",
      "docs/reviews/credentials-policy.md": "Credentials approval policy",
      "docs/reviews/auto-merge.md": "PRs that merge themselves",
      "docs/reviews/website-review.md": "Automated website review",
      "docs/reference/config/README.md": "Config",
      "docs/integrations/README.md": "Integrations",
    };
    for (const [page, title] of Object.entries(titles))
      expect(read(page).split("\n")[0], page).toBe(`# ${title}`);
  });

  it("give the rules a glossary entry", () => {
    expect(read("docs/reference/glossary.md")).toMatch(/^### Rules$/m);
  });
});

describe("the docs on installing Lunamill", () => {
  const INSTALL = "docs/get-started/install.md";

  it("install it with the command Lunamill itself prints", () => {
    for (const page of [
      INSTALL,
      "README.md",
      "docs/get-started/quick-start.md",
    ])
      expect(read(page), page).toContain(
        `\`\`\`bash\n${INSTALL_COMMAND}\n\`\`\``,
      );
  });

  it("name npm's install of Lunamill on no page, and its uninstall only on the install page", () => {
    expect(
      pages().filter((p) =>
        /npm (?:install|i|add)\b[^\n]*@lunamill-ai\/lunamill/.test(read(p)),
      ),
    ).toEqual([]);
    expect(
      pages().filter((p) =>
        read(p).includes("npm uninstall -g @lunamill-ai/lunamill"),
      ),
    ).toEqual([INSTALL]);
  });

  it("link Node's download page only from the install page, a tool's own page, and the page for developing Lunamill", () => {
    const linking = pages().filter((p) => read(p).includes("nodejs.org"));
    expect(linking).toContain(INSTALL);
    expect(
      linking.filter(
        (p) =>
          p !== INSTALL &&
          p !== "docs/developing.md" &&
          !p.startsWith("docs/integrations/"),
      ),
    ).toEqual([]);
  });

  it("say where Lunamill runs, with the single file working and no file for Windows itself promised", () => {
    const everywhere = flat(
      sectionOf(read("docs/about/limitations.md"), "## Everywhere"),
    );
    expect(everywhere).toContain(
      "**It runs on macOS and Linux,** and on Windows only through WSL.",
    );
    expect(everywhere).not.toContain("Windows itself");
    const built = rows(
      sectionOf(read("docs/developing.md"), "## What is built"),
    );
    const stateOf = (part: RegExp) =>
      built.filter(([name]) => part.test(name!)).map(([, state]) => state);
    expect(stateOf(/^A single file for macOS and Linux/)).toEqual(["Working"]);
    expect(stateOf(/Windows itself/)).toEqual([]);
  });
});

type Fields = Record<string, readonly string[]>;

const TOKEN_FIELDS = [
  "input",
  "cacheWrite5m",
  "cacheWrite1h",
  "cacheRead",
  "output",
];

const inBackticks = (text: string) =>
  [...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/** Each event type `docs/usage/what-is-sent.md` names, with every name in
 * backticks beside it: a row of "Each event", or a part of the sentence on
 * what an older Lunamill sends. */
function eventsNamed(page: string): Map<string, string[]> {
  const section = sectionOf(page, "## Each event");
  const found = new Map<string, string[]>();
  for (const [event, , holds] of rows(section))
    for (const type of inBackticks(event!))
      found.set(type, [
        ...inBackticks(holds!),
        ...(holds!.includes("the same tokens") ? TOKEN_FIELDS : []),
      ]);
  const older = /An older Lunamill also sends ([\s\S]*?)\.(\n|$)/.exec(section);
  for (const part of older?.[1]!.split(";") ?? []) {
    const [type, ...fields] = inBackticks(part);
    if (type !== undefined) found.set(type, fields);
  }
  return found;
}

/** What `docs/usage/what-is-sent.md` leaves out of the events' list, and each
 * type it names that the list doesn't have. */
function unsaid(
  page: string,
  envelope: readonly string[],
  data: Fields,
): string[] {
  const carried = rows(sectionOf(page, "## What every event carries")).flatMap(
    ([field]) => inBackticks(field!),
  );
  const events = eventsNamed(page);
  return [
    ...envelope
      .filter((field) => !carried.includes(field))
      .map((field) => `every event's ${field}`),
    ...Object.entries(data).flatMap(([type, fields]) => {
      const named = events.get(type);
      if (named === undefined) return [type];
      return fields
        .filter((field) => !named.includes(field))
        .map((field) => `${type}'s ${field}`);
    }),
    ...[...events.keys()]
      .filter((type) => !(type in data))
      .map((type) => `no such event: ${type}`),
  ];
}

describe("unsaid", () => {
  const page = `# What is sent

## What every event carries

| Field | What it holds |
| --- | --- |
| \`id\` | The event's ID |

## Each event

| Event | What happened | What its \`data\` holds |
| --- | --- | --- |
| \`stage.ended\` | A run ended | \`outcome\`, such as \`stopped\` |
| \`session.usage\` | A total | the same tokens |

An older Lunamill also sends \`stage.started\`; \`session.active\`, with
\`ms\`; and \`ci.result\`, with \`passed\`.
`;
  const data = {
    "stage.ended": ["outcome"],
    "session.usage": TOKEN_FIELDS,
    "stage.started": [],
    "session.active": ["ms"],
    "ci.result": ["passed"],
  };

  it("finds nothing on a page that names every field and type", () => {
    expect(unsaid(page, ["id"], data)).toEqual([]);
  });

  it("finds a field every event carries that the page leaves out", () => {
    expect(unsaid(page, ["id", "v"], data)).toEqual(["every event's v"]);
  });

  it.each([
    ["in its row", "stage.ended", "ms"],
    ["in the sentence on an older Lunamill", "ci.result", "ms"],
  ])("finds a type's field left out %s", (_, type, field) => {
    const more = {
      ...data,
      [type]: [...data[type as keyof typeof data], field],
    };
    expect(unsaid(page, ["id"], more)).toEqual([`${type}'s ${field}`]);
  });

  it("finds a field that only another type's row names", () => {
    const more = { ...data, "session.usage": [...TOKEN_FIELDS, "outcome"] };
    expect(unsaid(page, ["id"], more)).toEqual(["session.usage's outcome"]);
  });

  it("finds a type the page leaves out", () => {
    expect(unsaid(page, ["id"], { ...data, "ci.run": ["commit"] })).toEqual([
      "ci.run",
    ]);
  });

  it("finds a second type in a row that is not an event", () => {
    const two = page.replace(
      "| `stage.ended`",
      "| `stage.ended`, `stage.lost`",
    );
    expect(unsaid(two, ["id"], data)).toEqual(["no such event: stage.lost"]);
  });

  it.each(["stage.ended", "ci.result"] as const)(
    "finds that %s, which the page names, is not an event",
    (type) => {
      const { [type]: _, ...fewer } = data;
      expect(unsaid(page, ["id"], fewer)).toEqual([`no such event: ${type}`]);
    },
  );
});

describe("the docs on usage reporting", () => {
  const PAGES = [
    "README.md",
    "cloud-builds.md",
    "commands.md",
    "dashboard.md",
    "what-is-sent.md",
  ];

  it("are five pages", () => {
    expect(readdirSync(join(PACKAGE, "docs/usage")).sort()).toEqual(PAGES);
  });

  it("say on each page's third line that app.lunamill.ai is invite-only, the setting's page included", () => {
    const without = [
      ...pages().filter((page) => page.startsWith("docs/usage/")),
      "docs/reference/config/telemetry.md",
    ].filter(
      (page) =>
        read(page).split("\n")[2] !==
        "_Early access: app.lunamill.ai is invite-only for now._",
    );
    expect(without).toEqual([]);
  });

  it("name 30 days only as how long what can't be sent waits, never as what a sign-in or a pause sends", () => {
    const named = [
      ...PAGES.map((page) => `docs/usage/${page}`),
      "docs/developing.md",
    ]
      .flatMap((page) => read(page).split("\n"))
      .filter((line) => line.includes("30 days"));
    expect(named).toEqual([
      "  keeps 30 days or 10 MB, and drops the oldest first.",
    ]);
  });

  it("say how to delete what was sent, and never that it can't be deleted", () => {
    const dashboard = read("docs/usage/dashboard.md");
    expect(anchorsOf(dashboard)).toContain("delete-what-was-sent");
    const section = (heading: string) =>
      dashboard.split(/^## /m).find((s) => s.startsWith(`${heading}\n`));
    expect(section("Keys")).toContain("(#delete-what-was-sent)");
    expect(section("Delete what was sent")).toMatch(
      /\*\*Settings\*\*[^.]*\*\*Delete usage\*\*/,
    );

    const linking = PAGES.filter((page) =>
      read(`docs/usage/${page}`).includes(
        "(dashboard.md#delete-what-was-sent)",
      ),
    );
    expect(linking.sort()).toEqual([
      "README.md",
      "cloud-builds.md",
      "what-is-sent.md",
    ]);

    const refusing = PAGES.filter((page) =>
      /no way to (delete|have (it|them|your usage) deleted)|(it|usage|sent) (can't|cannot) be deleted/i.test(
        read(`docs/usage/${page}`).replace(/\s+/g, " "),
      ),
    );
    expect(refusing).toEqual([]);
  });

  it("show an event as the schema takes it, with every field it can carry", () => {
    const [, shown] = /^```json\n([\s\S]*?)^```/m.exec(
      read("docs/usage/what-is-sent.md"),
    )!;
    const event = JSON.parse(shown!) as TelemetryEvent;
    expect(validateEvent(event)).toEqual({ ok: true, event });
    expect(Object.keys(event)).toEqual([...ENVELOPE_FIELDS, "data"]);
    expect(Object.keys(event.data)).toEqual(DATA_FIELDS[event.type]);
  });

  it("name every field and event Lunamill can send, and no other event", () => {
    expect(Object.keys(DATA_FIELDS)).toEqual(EVENT_TYPES);
    expect(
      unsaid(read("docs/usage/what-is-sent.md"), ENVELOPE_FIELDS, DATA_FIELDS),
    ).toEqual([]);
  });
});
