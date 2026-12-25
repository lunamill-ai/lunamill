# Board

A board shows every ticket's state in one view, a column for each state,
and the [board sync](../reference/glossary.md#board-sync) keeps it up to
date. `lunamill status` prints the same picture in a terminal.

## What you get

### The six states

A ticket is always in one of six states, and your board shows each state in
a column. These are the columns `lunamill init` adds, or matches to the
columns you already have:

| Column        | What it means                                                           |
| ------------- | ----------------------------------------------------------------------- |
| Backlog       | Nothing is happening                                                    |
| In refinement | A session is turning it into a spec, or the spec waits for your answers |
| Ready         | You approved it for a build in the cloud                                |
| In progress   | A session is building it, or a build stopped and waits for you          |
| In review     | Its pull request is open                                                |
| Done          | Its pull request merged, or you closed it                               |

Two moves are yours: approving a ticket moves it to Ready, and merging its
pull request moves it to Done, unless the change merges itself. Lunamill
moves it through every other column.

## What it needs

A board, and a token that can write to it, which init asks for on your personal
account ([GitHub Projects](../integrations/github-projects.md)).

## Turn it on

Run `lunamill init`, check "A board", and choose a new board or one you
already have.

**It worked when** `lunamill doctor` shows ✓ beside the board, and the
board shows your open tickets that carry Lunamill's
[label](tickets.md#which-tickets-are-lunamills).

In an organization, the owner chooses the board once, with
[`lunamill init --org`](../get-started/organization.md#set-an-organization-up-once),
and each repository takes it from the organization's
[preset](../concepts/presets.md).

### You already have a board

When your board lacks Lunamill's columns, init has your coding agent
match yours to the six states, sending only their names, and asks you to
confirm:

```text
? Which board? Use an existing one: Shop board (#3)

Board 3 has the columns Todo, In Progress, Code review, and Done.
Asking Claude Code which of them shows each of Lunamill's six states...

  State      Column
  backlog    Todo
  refining   none, shows in Todo
  ready      none
  building   In Progress
  review     Code review
  done       Done

? Use these columns? (Use arrow keys)
❯ Yes
  Change some
  No: add Lunamill's columns instead
```

A state with no column shows in the column of the state before it, so
here a ticket being refined stays in Todo. With no Ready column, you start
each build with `/lunamill-build 12`, so init offers none only when
[`builds.trigger`](../reference/config/builds.md#builds) is `manual`.

**Yes** saves the table under
[`tickets.columns`](../reference/config/tickets.md#ticketscolumns).
**No** adds the columns your board lacks, and leaves tickets in your other
columns alone. When the coding agent can't answer, init asks you for each
column instead.

Lunamill never renames or deletes your columns. Your board's own
automations, such as moving a closed ticket to Done, may fight the board
sync: turn them off if tickets jump unexpectedly.

With no refining column, moving a ticket back to Backlog does nothing,
since it already shows there while it is refined.

### Your tickets already have fields

When your tickets have text fields of their own, such as "Acceptance
criteria", refinement can write into them instead of the description.
Create the field before you run init, and your coding agent suggests
which of Lunamill's four parts goes in it:

```text
acme/shop's tickets have the text fields Acceptance criteria, Design notes, and Customer.
Asking Claude Code which of them should hold each of Lunamill's fields...

  Lunamill field        Ticket field
  Decisions             the description
  Spec                  Acceptance criteria
  Acceptance criteria   Acceptance criteria
  For the builder       Design notes

? Use these ticket fields? (Use arrow keys)
❯ Yes
  Change some
  No: keep everything in the description
```

**Yes** saves the four lines under
[`tickets.fields`](../reference/config/tickets.md#ticketsfields). A
field of the board itself can't hold a part, since a Spec is longer than
it allows.

**It worked when** init's checks end with
`✓ acme/shop's tickets have every field the config names`. To be asked
again, delete the four lines and run `lunamill init`.

## How it works

### The fields the sync writes

| Field   | What it shows                                                |
| ------- | ------------------------------------------------------------ |
| Status  | The column                                                   |
| Session | Which session is on the ticket, or "Waiting on you"          |
| Runs in | Whether that session is on a machine or in the cloud         |
| Cost    | An estimate of what its sessions used, refining and building |

Sessions never write the board. They record what they did on the ticket,
and the **board sync**, a workflow in your repository's CI, sets the board
to match, overwriting anything typed into its fields. It runs after a
session records something, when a pull request opens, closes, merges, is
marked ready, or is made a draft, and nightly.

## Its config

[`tickets.board`](../reference/config/tickets.md#tickets) names the
board, `tickets.columns` the column for each state, and `tickets.fields`
the ticket field for each part. `lunamill init` writes all three.

## When something goes wrong

Run `lunamill board check`: it marks a problem with ✗, such as a column
your config names that the board lacks.
[Commands](../reference/cli.md#setting-up) says what to do about each
mark.

## Integrations

- [GitHub Projects](../integrations/github-projects.md)
- [GitHub](../integrations/github.md)
- [GitHub organizations](../integrations/github-organizations.md)
