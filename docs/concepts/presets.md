# Presets

A preset holds the config several repositories share, and any agents and
skills of yours that config names. A repository that follows one gets a
pull request whenever it changes. [Writing a preset](#writing-a-preset)
says how to make one.

```yaml
version: 1
repository: acme/billing
presets:
  - acme/lunamill-config # what every Acme repository shares
  - acme/lunamill-config//node # extra config for Acme's Node repositories
commands:
  gate:
    - npm run check # this repository's own
```

A preset's name is the repository on your code host that holds it,
`OWNER/NAME`, and one in a folder adds `//` and the folder. Config stacks
in this order, each over the one before, and `lunamill sync` writes the
result into the lock:

**Lunamill's defaults → each preset → your file → the lock**

## Adding a preset

```bash
lunamill preset add acme/lunamill-config//node
```

It shows what the preset would change here, and asks before it changes
anything:

```text
acme/lunamill-config//node at 3f9c2e1, from November 20, would change this config here:

  added
    plugins.build.reviewers    + node-deps-reviewer
  replaces the default
    pr-review.rounds           2 → 3
  disagrees with acme/lunamill-config
    rules.small-change-lines   acme/lunamill-config: 40   this preset: 30
  replaced by your .lunamill/config.yaml
    commands.gate              yours: npm run check   this preset's: npm test

  writes .claude/agents/node-deps-reviewer.md

Choose:
  rules.small-change-lines: 30 from this preset, or 40 from acme/lunamill-config? [30/40] 30
  commands.gate: keep yours, or drop it and use this preset's? [keep/drop] keep

Apply? [y/N] y
✓ Added acme/lunamill-config//node to .lunamill/config.yaml, pinned at 3f9c2e1 in .lunamill/config.lock.
```

The preset is pinned to its newest commit, and added at the end of the
list. Outside a terminal nothing changes unless you add `--yes`, which
keeps your own config and lets the later preset win, and `--dry-run`
only shows the summary.

**It worked when** `lunamill config explain` marks the preset's values
with its name:

```yaml
rules:
  small-change-lines: 30 # acme/lunamill-config//node, chosen over acme/lunamill-config
```

Commit `.lunamill/config.yaml`, `.lunamill/config.lock`,
`.lunamill/choices.yaml` if you chose, and the files it wrote.
In a monorepo, `--in 'services/*'` applies a preset to some folders only
([How presets combine](#how-presets-combine)).

## Your choices

Each answer where two presets disagree is kept in
`.lunamill/choices.yaml`, which you commit but don't edit:

```yaml
rules.small-change-lines: acme/lunamill-config//node
```

A choice names the preset, not its value, so when that preset later
changes 30 to 25, you get 25 without being asked. To see and change every
choice, run `lunamill preset choices`, or record one without questions
with `lunamill preset choose pr-review.rounds acme/lunamill-config//node`.

## When a preset changes

A merge into the preset's default branch reaches each repository that
follows it as a pull request from the
[update job](../maintain/updating.md#what-happens), which moves the pin and
says what changes:

```text
acme/lunamill-config 3f2a91c → 8d04e7b

Changes here:
- plugins.build.reviewers: + acme-a11y-reviewer,
  which wrote .claude/agents/acme-a11y-reviewer.md

Needs a choice:
- pr-review.rounds: acme/lunamill-config now sets 2, and
  acme/lunamill-config//node sets 3. 3 applies, from the later
  preset, until you choose.
```

It is safe to merge as it stands. To choose otherwise, run
`lunamill preset choices` on its branch and push what it wrote. Closing it
keeps the commit you have.

Without [builds in the cloud](../cloud/cloud-builds.md), run
[`lunamill update`](../maintain/updating.md#doing-it-yourself) yourself.
A preset with a problem opens no pull request: the update job fails
with the line that says what is wrong.

## Removing a preset

```bash
lunamill preset remove acme/lunamill-config//node
```

It shows a summary and asks first, as `preset add` does, then removes the
preset, its choices, and the files it shipped, and syncs. It reads only
your repository, so it works even when the preset's repository is gone.

## How presets combine

| Kind of key                                                                                                                                                | What applies when more than one sets it                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| A single value, such as [`rules.small-change-lines`](../reference/config/rules.md#rules)                                                                   | The later preset's, unless you [chose](#your-choices) another. Your own file wins over all |
| A list of commands, such as [`commands.gate`](../reference/config/commands.md#commandsgate)                                                                | One whole list: the later preset's, unless you chose another                               |
| A list of plugins or values, such as [`cloud.allowed-hosts`](../reference/config/cloud.md#cloudallowed-hosts)                                              | Every one, each once, unless your own file says `none`                                     |
| [`merge.approval-policies`](../reference/config/merge.md#mergeapproval-policies) and [`merge.automatic.deny`](../reference/config/merge.md#mergeautomatic) | Every one, but a policy you turn [off](#turning-a-setting-off)                             |
| A key that names its tool with `type`, such as [`tickets`](../reference/config/tickets.md#tickets)                                                         | The whole key from one place                                                               |
| An agent, skill, or policy file a preset ships                                                                                                             | The later preset's, unless you chose another. A file your repository wrote always stays    |

A preset added with `--in` is for its folders only. Its commands run in
each folder after the ones that apply without it, its paths start at each
folder, and [it can set only some keys](../reference/config/presets.md#presets).

## Changing what a preset sets

Write the setting in your own `.lunamill/config.yaml`, and run
`lunamill sync`. Whether your line replaces the preset's or joins it is in
[How presets combine](#how-presets-combine).

```yaml
builds:
  trigger: own-server # the poller your organization hosts, in place of its schedule
```

**A preset's setting that only works with the value you replaced stops
applying too.** Here that is
[`builds.poll-minutes`](../reference/config/builds.md#builds), how often the
schedule runs:

| You write                                                                          | What the preset's config no longer sets                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`builds.trigger`](../reference/config/builds.md#builds): `own-server` or `manual` | `builds.poll-minutes`                                                                                                                                                                                                          |
| [`tickets.board: none`](../reference/config/tickets.md#tickets)                    | [`tickets.columns`](../reference/config/tickets.md#ticketscolumns), the board's [`tickets.fields`](../reference/config/tickets.md#ticketsfields), and `builds.trigger`, which is then `manual`: no build starts from the board |
| [`tickets.columns.ready: none`](../reference/config/tickets.md#ticketscolumns)     | `builds.trigger`, which is then `manual`                                                                                                                                                                                       |
| [`site: none`](../reference/config/site.md#site)                                   | `lunamill-ui-reviewer` and `lunamill-design` under [`plugins`](../reference/config/plugins.md#plugins)                                                                                                                         |
| [`commands.end-to-end: none`](../reference/config/commands.md#commandsend-to-end)  | `lunamill-e2e-reviewer` under `plugins`                                                                                                                                                                                        |

**It worked when** `lunamill config explain` marks your line `over` the
preset:

```yaml
builds:
  trigger: own-server # over acme/lunamill-config
```

### Turning a setting off

Write `none` in your own file:

```yaml
commands:
  coverage: none
site: none
cloud:
  allowed-hosts: none # drops every host the presets list
```

To leave out one [plugin](plugins.md) or approval policy and keep the rest,
name it with `off: true`:

```yaml
plugins:
  build:
    reviewers:
      - agent: acme-security-reviewer
        off: true
```

- **`none` drops a whole list,** and you can't list your own values beside
  it. To drop one host, ask the preset's owner to take it out.
- **[`merge.automatic.deny`](../reference/config/merge.md#mergeautomatic)
  can't be `none`,** and neither can
  [`merge.approval-policies`](../reference/config/merge.md#mergeapproval-policies),
  whose policies you turn off one at a time. They keep a merge waiting
  for a person.

### When sync says the poller reads something else

```console
$ lunamill sync
.lunamill/config.yaml: tickets.board: is 9, but the poller in acme/lunamill-config reads board 7, so a ticket on yours never starts a build. Take the line out, or set builds.trigger to manual
```

Your organization's [poller](../cloud/builds-from-the-board.md#the-poller)
serves every repository, so it reads these only from the preset:
`tickets.board`, `tickets.columns.ready`, [`tickets.labels.lunamill`](../reference/config/tickets.md#ticketslabels),
`builds.max-per-hour`, and `builds.poll-minutes`. Where your organization
hosts that poller on a server, the line says `the poller acme hosts`. When
your own file sets the trigger to `manual`, it leaves your repository
alone, and you can set them all.

## Who can read a preset

A preset's repository is read only when you add it, when an update looks
for a newer commit, and when a pull request adds it or moves its pin.
Everything else reads the lock and the copies in your repository, so a
preset's repository that is deleted or made private stops only its updates.

| Whose preset it is                           | How your machine reads it | How a run in the cloud reads it                                                                                                                                           |
| -------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Your repository's owner's, public or private | With your sign-in         | With the [build token](../security/credentials.md), or the [organization's App](../integrations/github-organizations.md) where it is installed on the preset's repository |
| Another owner's, and public                  | With no sign-in           | With no sign-in                                                                                                                                                           |
| Another owner's, and private                 | It is refused             | It is refused                                                                                                                                                             |

Under the organization's App, a pull request's check reads a preset with a
token that can only read that preset's repository.

## A preset from someone else

Any public repository with a `lunamill-preset.yaml` is a preset, added by
its address. Read it first: it brings commands Lunamill runs on your
machines and in CI, and files your sessions follow.

It is pinned to a commit, only a person at a terminal can add it, since
`--yes` is refused, and every update is a pull request. A private preset
of another owner can't be followed: keep a copy in a repository of your
own, and add that.

## Writing a preset

A preset is a folder in a repository on your code host.

### Making the repository

1. **Create a repository,** or use one you have. Name it `lunamill-config`
   and `lunamill init` finds it in every repository of the same owner. For
   an organization,
   [`lunamill init --org`](../get-started/organization.md#set-an-organization-up-once)
   creates it with a first preset.
2. **Write `lunamill-preset.yaml` at its root.** It takes the same
   keys as `.lunamill/config.yaml`
   ([Config](../reference/config/README.md#every-key)), except the
   [three it can't set](#what-a-preset-cant-set), so a line moves between
   the two unchanged. This one shares the board, and how builds name branches with
   [`code-host.branch-name`](../reference/config/code-host.md#code-host):

   ```yaml
   # The preset for every acme repository.
   version: 1 # the config's version, as in .lunamill/config.yaml
   tickets: # the ticket system and board every repository shares
     type: github
     board: 7
     columns: # the column that shows each state
       backlog: Backlog
       refining: In refinement
       ready: Ready
       building: In progress
       review: In review
       done: Done
   code-host:
     type: github
     branch-name: "feature/{user}/{ticket}" # how a build names its branch
   rules:
     small-change-lines: 40 # the size of a small change
   plugins:
     build:
       reviewers:
         - agent: acme-security-reviewer # shipped in agents/ below
           files:
             - src/**
   ```

   With [`tickets`](../reference/config/tickets.md#tickets) in a preset, `lunamill init` asks no repository that
   follows it about tickets or a board, and one
   [poller](../cloud/builds-from-the-board.md#the-poller) starts all their
   builds. Init also shows the first-line comment beside the preset's name.

3. **Add the agents and skills its config names** beside it, and each
   approval policy's files
   ([Approval policies](../reviews/approval-policies.md#ship-a-policy-in-a-preset)).
   `lunamill sync` copies them into each repository that follows it.
4. **For a second preset,** such as one for Node repositories, add a folder
   with its own `lunamill-preset.yaml`. Its name is
   `acme/lunamill-config//node`.

   ```text
   acme/lunamill-config
   ├── lunamill-preset.yaml           # the preset acme/lunamill-config
   ├── agents/
   │   └── acme-security-reviewer.md  # agents/NAME.md
   ├── skills/
   │   └── acme-refine/SKILL.md       # skills/NAME/SKILL.md
   ├── approval-policies/
   │   └── licenses/                  # approval-policies/NAME/
   └── node/
       └── lunamill-preset.yaml       # the preset acme/lunamill-config//node
   ```

A preset names no version of Lunamill. One that uses a key a
repository's version doesn't know stops `lunamill preset add` and
`lunamill update` there, with that key's name.

### What a preset can't set

[`repository`](../reference/config/README.md#repository),
[`merge.automatic.allow`, and `merge.automatic.commands`](../reference/config/merge.md#mergeautomatic)
belong to each repository, since they decide who a session takes
instructions from and what merges without a person. A preset also can't
name another preset, so each repository lists every preset it follows, in
one place.

### Checking and releasing

In a checkout of the preset's repository, run:

```console
$ lunamill preset check
lunamill-preset.yaml        1 agent, 1 skill
node/lunamill-preset.yaml   no agents or skills
```

**It worked when** it lists every preset and nothing else. A problem gets a
line saying what to change, and the command fails:

```text
node/lunamill-preset.yaml: merge.automatic.allow: a preset can't set this. Remove it, and set it in each repository that wants it
```

In an organization's `lunamill-config`, it also fails when the poller
workflow's schedule differs from
[`builds.poll-minutes`](../reference/config/builds.md#builds).

Then merge it: a merge into the default branch is the release, and each
repository that follows the preset gets a pull request
([When a preset changes](#when-a-preset-changes)). To try a change
in one repository first, put it in a folder of its own, such as `next/`,
and follow `acme/lunamill-config//next` there.
