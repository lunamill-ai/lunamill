# How Lunamill fits your repository

Lunamill reads everything you can set from one config file, in a
`.lunamill/` folder of its own, and copies its skills and agents in where
your coding agent reads them. This page says which files are yours, what
the rules are, and what you can add.

## The config file

Everything you can change is in `.lunamill/config.yaml`, which
`lunamill init` writes. [Config](../reference/config/README.md) lists
every key. After you change one, run:

```bash
lunamill sync
```

The sync combines Lunamill's defaults, each [preset](presets.md), and your
file into `.lunamill/config.lock`, the
[lock](../reference/glossary.md#lock), which you commit and never edit. Every
command reads the lock, so until you sync, a command stops and says so:

```text
.lunamill/config.yaml changed since the last sync. Run: lunamill sync
```

## Where Lunamill's files are

[`lunamill sync`](../reference/cli.md) writes most of them, and
you commit what it writes:

```text
.lunamill/
  config.yaml            yours: you write it
  config.lock            the sync writes it
  choices.yaml           a preset command writes it from your answers
  rules.md               the sync writes it
  change-types.md        yours: you write it
  approval-policies/     yours: you write your own
    credentials/         the sync writes it
.claude/
  skills/lunamill-*/     the sync writes them
  agents/lunamill-*.md   the sync writes them
  settings.json          your coding agent's: the sync adds Lunamill's hooks
.github/workflows/
  lunamill.yml           the sync writes it
  lunamill-review.yml    the sync writes it
CLAUDE.md                yours: the sync adds one line, @.lunamill/rules.md
```

Never edit a file the sync writes: the next sync puts it back.

- `choices.yaml` keeps your answer where two presets disagree
  ([Your choices](presets.md#your-choices)).
- `change-types.md` lists the kinds of change your repository gets, such
  as a bug fix or a new page. `/lunamill-trace` checks a change to the
  rules against each kind ([Skills and agents](../reference/skills.md)).
- `approval-policies/` holds the checks that make a pull request wait for
  a person ([Approval policies](../reviews/approval-policies.md)).
  `credentials/` is the one Lunamill ships.
- The [hooks](../reference/glossary.md#hook) in `settings.json` are the
  commands your coding agent runs before a commit and around a session.

Your coding agent reads skills, agents, and hooks only from `.claude/`, so
those stay there. A repository set up before 0.2.0 has the rest there too,
until its update moves them ([Lunamill's files moved in 0.2.0](../maintain/updating.md#lunamills-files-moved-in-020)).

## What the sync copies in

`lunamill sync` also writes Lunamill's own skills, agents, and rules into
your repository, each named `lunamill-...`, and two short CI workflow files
that call Lunamill's jobs at the version your lock names. You don't edit
them.

- **A skill** is a set of instructions a
  [session](../reference/glossary.md#session) follows, such as
  `/lunamill-build 12`. **An agent** is a reviewer a session launches,
  which reads and reports and changes nothing.
  [Skills and agents](../reference/skills.md) lists each one.
- **The rules** are the process every session follows, such as how small a
  change can be and still skip the heavier steps. They are in
  `.lunamill/rules.md`, which one line in `CLAUDE.md` imports.

### Changing the rules

Two rules hang on a number: the size of a small change, under
[`rules`](../reference/config/rules.md#rules), and the rounds of review
a session answers, under [`pr-review`](../reference/config/pr-review.md#pr-review).
Set either, then sync:

```yaml
rules:
  small-change-lines: 40
pr-review:
  enabled: true
  rounds: 3
```

Change any other rule in your own `CLAUDE.md`, which wins over Lunamill's
rules. Write it under a heading named for the rule and ": this
repository", such as "Small changes: this repository", which is where
Lunamill's rules look for yours.

## What you add

### Plugins

A [plugin](plugins.md) is one of your own skills or agents that Lunamill
calls at a step of the workflow, such as a reviewer for your database
migrations.

### Presets

A [preset](presets.md) holds the config several repositories share, such
as the board and your reviewers, in a folder on your code host.

### Specs

Each change your users will see is built from a [Spec](specs.md) in its
ticket: numbered "When this, then that" lines, each checked by a test the
pull request names.
