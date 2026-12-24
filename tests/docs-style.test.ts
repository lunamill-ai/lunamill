// How a page of the docs reads: a short opening, short paragraphs, diagrams
// drawn one way, and a ceiling on the words, as the docs-writing skill says.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fencedLines } from "../src/lib/fences.mts";

const read = (page: string) => readFileSync(page, "utf8");

/** Every page under `docs/` but `docs/developing.md`. */
const docsPages = () =>
  readdirSync("docs", { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".md") && f !== "developing.md")
    .sort()
    .map((f) => `docs/${f}`);

/** Every page a reader reads: the README and the docs pages. */
const readerPages = () => ["README.md", ...docsPages()];

type Block = { kind: "paragraph" | "other"; text: string; line: number };

/** The blocks of a page, split at blank lines, with fenced code left out.
 * A heading, a list, a table, a quote, or HTML is "other"; the rest is a
 * paragraph, its lines joined. */
export function blocks(text: string): Block[] {
  const lines = text.split(/\r?\n/);
  const fenced = fencedLines(text);
  const out: Block[] = [];
  let current: string[] = [];
  let start = 0;
  const flush = () => {
    if (current.length === 0) return;
    const first = current[0]!.trimStart();
    const other = /^(#|[-*+] |\d+\. |\||>|<)/.test(first);
    out.push({
      kind: other ? "other" : "paragraph",
      text: current.map((l) => l.trim()).join(" "),
      line: start + 1,
    });
    current = [];
  };
  lines.forEach((line, i) => {
    if (fenced[i] || line.trim() === "") {
      flush();
      return;
    }
    if (current.length === 0) start = i;
    current.push(line);
  });
  flush();
  return out;
}

/** The sentences of a paragraph: inline code and links' targets set aside,
 * split after `.`, `?`, or `!` followed by a space and a capital letter or
 * a quote. A number such as `22.18` and "e.g." don't end one. */
export function sentences(paragraph: string): string[] {
  const plain = paragraph
    .replace(/`[^`]*`/g, "code")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\b(e\.g|i\.e|etc|vs)\./gi, "$1");
  return plain
    .split(/(?<=[.?!][*_"')\]]*)\s+(?=[*_"'(]*[A-Z/])/)
    .filter((s) => s.trim() !== "");
}

/** The first paragraph of prose under a page's title. */
export function opening(text: string): Block | undefined {
  return blocks(text).find((b) => b.kind === "paragraph");
}

/** What is wrong with a page's opening: more than three sentences, or a
 * start such as "For someone". */
export function openingFaults(page: string, text: string): string[] {
  const first = opening(text);
  if (!first) return [];
  const faults: string[] = [];
  const count = sentences(first.text).length;
  if (count > 3)
    faults.push(`${page}:${first.line}: opens with ${count} sentences`);
  if (/^For (someone|anyone)\b/.test(first.text))
    faults.push(`${page}:${first.line}: opens "${first.text.slice(0, 20)}…"`);
  return faults;
}

/** Each paragraph of more than three sentences. */
export function longParagraphs(page: string, text: string): string[] {
  return blocks(text)
    .filter((b) => b.kind === "paragraph")
    .filter((b) => sentences(b.text).length > 3)
    .map(
      (b) =>
        `${page}:${b.line}: ${sentences(b.text).length} sentences, "${b.text.slice(0, 40)}…"`,
    );
}

const YOURS = "classDef yours fill:#1d4ed8,color:#fff,stroke:#1d4ed8";

/** What breaks the diagram conventions in a page's Mermaid blocks. */
export function diagramFaults(page: string, text: string): string[] {
  const faults: string[] = [];
  const lines = text.split(/\r?\n/);
  let inBlock = false;
  let first = true;
  let start = 0;
  const labels = new Map<string, string>();
  const yours: string[] = [];
  const small = (at: string, label: string) => {
    if (!/^[A-Z/]/.test(label.trim()))
      faults.push(`${at}: the label "${label}" starts with a small letter`);
  };
  const end = () => {
    for (const id of yours)
      if (!/^You\b/.test(labels.get(id) ?? ""))
        faults.push(
          `${page}:${start}: "${id}" is blue but its words don't start with "You"`,
        );
  };
  lines.forEach((line, i) => {
    const at = `${page}:${i + 1}`;
    if (/^\s*```mermaid\s*$/.test(line)) {
      inBlock = true;
      first = true;
      start = i + 1;
      labels.clear();
      yours.length = 0;
      return;
    }
    if (!inBlock) return;
    if (/^\s*```\s*$/.test(line)) {
      inBlock = false;
      end();
      return;
    }
    const body = line.trim();
    if (body === "") return;
    if (first) {
      first = false;
      if (!/^flowchart\b/.test(body))
        faults.push(`${at}: a diagram that is not a flowchart`);
      return;
    }
    if (/^classDef\b/.test(body)) {
      if (body !== YOURS) faults.push(`${at}: a class other than yours`);
      return;
    }
    const cls = /^class\s+(\S+)\s+(\S+)$/.exec(body);
    if (cls) {
      if (cls[2] !== "yours") faults.push(`${at}: a class other than yours`);
      else yours.push(...cls[1]!.split(","));
      return;
    }
    if (/^(style|linkStyle)\b/.test(body))
      faults.push(`${at}: ${body.split(/\s/)[0]}`);
    if (/^(subgraph|end)\b/.test(body)) faults.push(`${at}: a group`);
    for (const m of body.matchAll(/(\w+)\{+"?([^}"]*)"?\}+/g))
      faults.push(`${at}: a diamond, "${m[2]}"`);
    // A box's label, quoted or not: a[...], a(...), a([...]).
    for (const m of body.matchAll(
      /(\w+)(?:\(\[|\[|\()"?([^"\])]*)"?(?:\]\)|\]|\))/g,
    )) {
      labels.set(m[1]!, m[2]!);
      small(at, m[2]!);
    }
    // An arrow's label: -->|...| or -- ... -->, quoted or not.
    for (const m of body.matchAll(/\|"?([^"|]*)"?\|/g)) small(at, m[1]!);
    for (const m of body.matchAll(/--\s+"?([^"]+?)"?\s+-->/g)) small(at, m[1]!);
    // A class set on the box itself: a["..."]:::yours.
    for (const m of body.matchAll(
      /(\w+)(?:\(\[[^\]]*\]\)|\[[^\]]*\]|\([^)]*\))?:::(\w+)/g,
    ))
      if (m[2] !== "yours") faults.push(`${at}: a class other than yours`);
      else yours.push(m[1]!);
  });
  return faults;
}

/** The words outside fenced code blocks, as `wc -w` counts them. */
export function proseWords(text: string): number {
  const fenced = fencedLines(text);
  return text
    .split(/\r?\n/)
    .filter((_, i) => !fenced[i])
    .join("\n")
    .split(/\s+/)
    .filter(Boolean).length;
}

/** The words of a page outside fenced code blocks and tables, headings
 * counted. */
export function pageWords(text: string): number {
  return proseWords(
    text
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("|"))
      .map((line) => line.replace(/^#+\s/, ""))
      .join("\n"),
  );
}

describe("a page's words", () => {
  it("count the prose and headings, and leave out code blocks and tables", () => {
    expect(
      pageWords(
        "# Two words\n\nThree more here.\n\n| A | B |\n| - | - |\n\n```bash\nlunamill x y\n```\n",
      ),
    ).toBe(5);
  });
});

describe("sentences", () => {
  it("splits after a stop followed by a capital letter", () => {
    expect(sentences("One here. Two there? Three!")).toHaveLength(3);
  });

  it("does not end one at a number, an abbreviation, or inline code", () => {
    expect(
      sentences(
        "Name a code host, e.g. GitHub, and Node 22.18. Run `a. B` now.",
      ),
    ).toHaveLength(2);
  });

  it("reads a link's words, not its target", () => {
    expect(sentences("See [the page](a.md#b. C) first. Then go.")).toHaveLength(
      2,
    );
  });
});

describe("openingFaults", () => {
  it("finds an opening of four sentences, and one that starts For someone", () => {
    expect(openingFaults("p", "# T\n\nA. B. C. D.\n")).toHaveLength(1);
    expect(openingFaults("p", "# T\n\nFor someone who reads.\n")).toHaveLength(
      1,
    );
    expect(openingFaults("p", "# T\n\nA. B. C.\n")).toEqual([]);
  });

  it("reads the first paragraph of prose, past a code block or a list", () => {
    expect(
      openingFaults("p", "# T\n\n```yaml\na: 1\n```\n\n- x\n\nA. B. C. D.\n"),
    ).toHaveLength(1);
  });
});

describe("longParagraphs", () => {
  it("finds a paragraph of four sentences, and leaves a list alone", () => {
    expect(longParagraphs("p", "# T\n\nA. B. C. D.\n")).toHaveLength(1);
    expect(longParagraphs("p", "- A. B. C. D.\n")).toEqual([]);
  });
});

describe("diagramFaults", () => {
  const diagram = (body: string) => "```mermaid\n" + body + "\n```\n";

  it("passes a flowchart drawn by the conventions", () => {
    expect(
      diagramFaults(
        "p",
        diagram(
          [
            "flowchart TB",
            '    write(["You write a ticket"]) -->|"/lunamill-refine 12"| refine["Refine on your machine"]',
            '    refine -->|"Review passes"| merge(["You merge it"])',
            '    merge --> done(["You close it"]):::yours',
            "    " + YOURS,
            "    class write,merge yours",
          ].join("\n"),
        ),
      ),
    ).toEqual([]);
  });

  it.each([
    ["another kind of diagram", "stateDiagram-v2\n    a --> b"],
    ["a group", 'flowchart TB\n    subgraph g["On your machine"]\n    end'],
    ["a diamond", 'flowchart TB\n    a{"Build where?"} --> b'],
    ["a linkStyle", "flowchart TB\n    a --> b\n    linkStyle 0 stroke:red"],
    ["a small letter", 'flowchart TB\n    a["refine"] -->|"ready"| b["Done"]'],
    [
      "blue on a box that isn't yours",
      'flowchart TB\n    a["Build"]\n    ' + YOURS + "\n    class a yours",
    ],
    ["an unquoted small letter", 'flowchart TB\n    a[refine] --> b["Done"]'],
    [
      "an unquoted small letter on an arrow",
      'flowchart TB\n    a["A"] -->|ready| b["Done"]',
    ],
    [
      "a small letter on an inline arrow",
      'flowchart TB\n    a["A"] -- "ready" --> b["Done"]',
    ],
    [
      "blue by ::: on a box that isn't yours",
      'flowchart TB\n    a["Build"]:::yours\n    ' + YOURS,
    ],
    ["another class by :::", 'flowchart TB\n    a["Build"]:::other'],
    [
      "another class",
      'flowchart TB\n    a["Build"]\n    classDef other fill:red',
    ],
  ])("finds %s", (_, body) => {
    expect(diagramFaults("p", diagram(body)).length).toBeGreaterThan(0);
  });
});

describe("proseWords", () => {
  it("counts the words outside fenced code blocks", () => {
    expect(proseWords("# Two words\n\n```bash\nnot counted here\n```\n")).toBe(
      3,
    );
  });
});

describe("the docs' style", () => {
  it("open each page in three sentences at most, and never For someone", () => {
    expect(readerPages().flatMap((p) => openingFaults(p, read(p)))).toEqual([]);
  });

  it("keep each paragraph to three sentences", () => {
    expect(readerPages().flatMap((p) => longParagraphs(p, read(p)))).toEqual(
      [],
    );
  });

  it("draw every diagram by the conventions", () => {
    expect(readerPages().flatMap((p) => diagramFaults(p, read(p)))).toEqual([]);
  });

  it("leave the next page to the site's buttons, with no Next: link", () => {
    expect(
      readerPages().filter((p) => /^\**Next:?\**:? \[/m.test(read(p))),
    ).toEqual([]);
  });

  it("hold 50,000 words of prose at most", () => {
    const words = docsPages().reduce((n, p) => n + proseWords(read(p)), 0);
    expect(words).toBeLessThanOrEqual(50_000);
  });

  it("hold 1,200 words outside code blocks and tables on a page", () => {
    expect(
      docsPages()
        .map((p) => ({ page: p, words: pageWords(read(p)) }))
        .filter(({ words }) => words > 1_200),
    ).toEqual([]);
  });
});

describe("the pages ticket 142 names", () => {
  it("open the workflow on its diagram, then a table linking each step", () => {
    const page = read("docs/workflow/README.md");
    expect(page.split("\n")[0]).toBe("# The workflow");
    expect(page).toContain('write(["You write a ticket"])');
    expect(page).toContain('merge(["You merge it"])');
    for (const step of [
      "tickets.md",
      "refine.md",
      "build.md",
      "review.md",
      "merge.md",
    ])
      expect(page).toContain(`](${step})`);
    expect(page).not.toMatch(/^## The six states/m);
  });

  it("open Board's What you get on the six states, as columns", () => {
    const page = read("docs/workflow/board.md");
    const what = page.split(/^## /m).find((s) => s.startsWith("What you get"));
    expect(what).toMatch(/^What you get\n+### The six states\n/);
    for (const column of [
      "Backlog",
      "In refinement",
      "Ready",
      "In progress",
      "In review",
      "Done",
    ])
      expect(what).toContain(`| ${column} `);
  });

  it("list no pages in the Concepts overview", () => {
    expect(read("docs/concepts/README.md")).not.toMatch(/^## The pages/m);
  });

  it("show gate and test-one for five languages in Your commands", () => {
    const page = read("docs/get-started/commands.md");
    for (const language of ["JavaScript", "Python", "Go", "PHP", "Rust"])
      expect(page).toMatch(
        new RegExp(`^\\| ${language} +\\| \`[^|]+\\| \`[^|]+\\|`, "m"),
      );
  });

  it("give Limitations its three headings and fifteen items", () => {
    const page = read("docs/about/limitations.md");
    expect(
      page
        .split("\n")
        .filter((l) => l.startsWith("## "))
        .map((l) => l.slice(3)),
    ).toEqual(["Everywhere", "In the cloud", "Website review"]);
    expect(page.split("\n").filter((l) => /^- \*\*/.test(l))).toHaveLength(15);
  });

  it("give the risks page its three parts", () => {
    expect(
      read("docs/security/risks.md")
        .split("\n")
        .filter((l) => l.startsWith("## "))
        .map((l) => l.slice(3)),
    ).toEqual([
      "In the cloud",
      "On your machine",
      "Your repository's settings",
    ]);
  });

  it("keep only updating, troubleshooting, and removing under maintain", () => {
    expect(readdirSync(join("docs", "maintain")).sort()).toEqual([
      "removing.md",
      "troubleshooting.md",
      "updating.md",
    ]);
  });
});

describe("the page on corrections", () => {
  it("is in the workflow folder, and the workflow page links it", () => {
    expect(read("docs/workflow/corrections.md").split("\n")[0]).toBe(
      "# When you correct a session",
    );
    expect(read("docs/workflow/README.md")).toContain("](corrections.md)");
  });
});
