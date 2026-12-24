---
name: docs-writing
description: How to write a page of Lunamill's docs, README.md and every page under docs/ but docs/developing.md - short pages, diagrams by one set of conventions, and the words the docs use. Load before writing or changing a docs page, by hand, in a build, or in dx-first.
---

# Writing a page of Lunamill's docs

`README.md` and every page under `docs/` but `docs/developing.md` is read
by someone who has never seen Lunamill and wants one thing done. Write it
the way Laravel's docs are written: say what the page gets them, show it,
and link to more where they need it. `docs-reader`, this repository's
reviewer, reads a changed page as that reader.

## The shape of a page

- **Open with what the page gets the reader,** in three sentences at most.
  No "For someone who…", no "At the end you know…". A test fails on an
  opening of more than three sentences, or one that starts "For someone" or
  "For anyone".
- **Show, then tell.** A command, a YAML block, or a diagram first, with
  one sentence around it.
- **Three sentences to a paragraph at most,** one idea each. A test fails
  on a longer paragraph outside a list, a table, or a code block.
- **The common case only.** An exception or an edge case goes on the
  reference page, linked.
- **Say only what the reader must do or decide.** What a command does for
  them is one sentence, and a link to the page that lists it.
- **Each fact has one home.** Every other page links to it.
- **Lead with the command that does it.** The same steps by hand go on a
  page of their own, linked once.
- **Say how to tell a step worked only when it can fail without saying
  so,** and name the command or the line that shows it, such as init's
  `✓ Opened …` or `lunamill gate` passing. A ticket getting a number, or a
  step whose next step fails loudly anyway, needs no "It worked when".
- **No "Next:" link to the next page.** The site's Previous and Next
  buttons lead there, in the drawer's order.
- **A setting the reader writes is shown as YAML they can paste,** with
  what each line is for.
- **Write it as you would say it to a new teammate.** Whole sentences, a
  person doing each thing, and an example where the rule is abstract. A
  table cell reads as part of a sentence, and no column repeats another. A
  column header names what its cells hold, such as "What it does", and
  reads on its own.
- **Prose counts.** A test fails when the words outside fenced code
  blocks, across every page under `docs/` but `docs/developing.md`, pass
  50,000, and when one of those pages has more than 1,200 words outside
  fenced code blocks and tables.

## Fixed headings

- **A feature page** (each page under `docs/reviews/` and `docs/cloud/`,
  and the board and specs pages) takes its `##` headings from this list,
  in this order: What you get; What it needs; Turn it on; How it works;
  Its config; When something goes wrong; Integrations. Its own sections
  are `###` under them.
- **An integration page** takes its `##` headings from: What Lunamill uses
  it for; You need; Set it up; What setup adds; Tokens and secrets; What
  Lunamill can and cannot do there; Limits that come from the tool, named
  for it; When something goes wrong; By hand.
- **A heading a page has nothing for is left out.** The ones it has keep
  the list's order. "Integrations" links each integration page the
  feature uses, when it uses one, and holds no step of that tool's own.
- **A troubleshooting heading is the symptom in the reader's words,** and
  each fix has one home: the page that owns what failed, which the heading
  links to.

## Diagrams

Draw a diagram, not paragraphs or a table, when a page explains a flow
that branches or loops, or who does what where. Every diagram is a Mermaid
`flowchart`, and every one uses the same shapes, colors, and words, so a
reader learns them once. The site sets the look (flat boxes, no gradients
or shadows), the spacing, and the size, so a diagram's source says none of
it.

| Shape                | Mermaid                                            | Means                                                                                                                                                                             |
| -------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rounded, filled blue | `merge(["You merge it"])` with `class merge yours` | Something you do. Its words start with "You", so it says so without the color                                                                                                     |
| Box                  | `local["Build on your machine"]`                   | Something Lunamill does, and where, when the page is about where: "on your machine", "in the cloud", or "on your code host". What it produces goes in the table under the diagram |

- **Two colors.** Blue,
  `classDef yours fill:#1d4ed8,color:#fff,stroke:#1d4ed8`, marks your
  boxes. Everything else, arrows included, keeps the site's default. No
  other `classDef`, no `style`, and no `linkStyle`.
- **A move of yours is a box, never a colored arrow.**
- **An arrow's label says what starts the next step,** in four words or
  fewer: the command you type, such as `/lunamill-build 12`, or an event,
  such as "Ticket to Ready column". Every step a person starts with a
  command shows that command.
- **A choice is a box with two labeled arrows out,** one for each way,
  blue when the choice is yours. No diamonds.
- **No groups.** A group's title sits where arrows enter it, so a box says
  where it runs instead.
- **Every label starts with a capital letter,** in a box or on an arrow.
  The one exception is a command, shown exactly as you type it. A board's
  columns are written as your board shows them, such as "In refinement".
- **A diagram only where the flow branches or loops.** A straight line of
  names is a line of text: **Backlog → In refinement → Ready**.
- **Ten boxes at most, top to bottom.** Left to right only when the whole
  line fits the page's width without shrinking.
- **Under a diagram of steps, a table** gives what each step produces, one
  row per step, each linking its page.

A test enforces the mechanical part: only `flowchart`; only the `yours`
class, on boxes whose words start with "You"; no `style`, `linkStyle`,
`subgraph`, or diamond; and every label starting with a capital letter or
a `/`.

## Words

- **American English, with the Oxford comma.**
- **Lunamill's own words:** ticket, follow-up, the six states, the seven
  roles. Not issue, card, or sweep.
- **"your personal account", never "your own account",** for a code host
  account that isn't an organization's.
- **Node is linked where a page says it's needed:** "[Node 22.18 or
  later](https://nodejs.org/en/download)".
- **"repository" in prose, titles, and file names.** "repo" only inside
  code, such as `your-name/your-repo`, and in "monorepo". "PR" in a title,
  "pull request" in prose.
- **A word Lunamill gives its own meaning,** such as "the sync" or "a
  session", links to its glossary entry where a page first uses it, rather
  than being defined there.
- **Outside `docs/integrations/` and the README, a page names the kind of
  tool, never the product:** code host, ticket system, board, cloud
  runner, coding agent, or spec tool. What only one tool has goes on that
  tool's page, and the page links it. A link to an integration page may
  name its tool. A test fails on a page that names one.
- **The command is always written `lunamill ...`.** It is installed once
  on a machine, so nothing runs it through `npx`, and a test fails on a
  page that does.
- **A skill is shown in Claude Code's form,** such as
  `/lunamill-refine 12`, with nothing more. A step that runs a skill shows
  its slash command, not only words to say to a session. The one table of
  each coding agent's form is on the Integrations overview.
- **A setting links to its entry on its page under
  `docs/reference/config/` where a page first names it,** such as
  `reference/config/tickets.md#ticketsfields`. A test fails on one that
  does not.
- **A page says what is built.** Anything not built carries the _Planned_
  mark where it is used, linked to "What is built" in
  `docs/developing.md`, and a test fails on a planned command named
  without it. A pull request that builds it removes the mark.
- **Examples carry the reason for a rule,** without the host's private
  history.
- **A code block's tag says what it holds:** `bash` for commands to run,
  `console` for a command and what it printed, each command after a `$ `
  prompt, `agent` for what the reader types into their coding agent's
  session, a slash command or a prompt, one to a block, `text` for output
  alone, the agent's reply included, and the file's language for a file.
  The site gives a block its Copy button by its tag, and a bar over a
  command: "Terminal" over `bash` and `console`, "AI coding agent" over
  `agent`. A test fails on a `$` prompt in a block not tagged `console`, on
  a `console` block without one, and on a `/lunamill-` command in a block
  not tagged `agent`.
