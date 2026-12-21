# Proposal

From [lunamill-ai/lunamill#209](https://github.com/lunamill-ai/lunamill/issues/209), whose "Proposed docs" holds the approved transcripts and docs.

## Why

A repository's own config is meant to win over its preset's. Three things get in the way: some overrides are refused, some are accepted and then never read, and turning a setting off works differently for each key. This ticket holds all three, since one rule for what an override does to the preset's values should answer them together. It includes what were #210 and #211.

### 1. An override is refused because the preset's related settings stay behind

Some overrides are refused, because the preset's other values stay behind and the check then runs on the mix of the two.

Seen with 0.2.2, in a repository whose preset sets a board, its columns, `builds.trigger: github-action`, and `builds.poll-minutes: 10`:

| The repository sets                                                                 | `lunamill sync` says                                        |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `builds.trigger: own-server`                                                        | `builds.poll-minutes needs builds.trigger: github-action`   |
| `builds.trigger: manual`                                                            | The same                                                    |
| `tickets.board: none`                                                               | `tickets.columns: needs tickets.board`                      |
| `tickets.columns.ready: none`                                                       | `no column shows ready ... or set builds.trigger to manual` |
| `tickets.columns.ready: none` and `builds.trigger: manual`, as that message says to | `builds.poll-minutes needs builds.trigger: github-action`   |

- The message names `.lunamill/config.yaml`, which does not hold the key it complains about.
- The docs say `manual` in a repository's own config keeps it out of the organization's poller (`docs/cloud/builds-from-the-board.md`). With such a preset it cannot be set.
- `lunamill init --org` writes `poll-minutes` in the preset for any interval but 5, so an ordinary organization meets this.
- `poll-minutes: null` is refused too, so the only way around it is to stop following the preset and copy its values. lunamill-ai/lunamill.ai did that to host its own poller.

The settings are combined in `combine` (`src/preset.mts`), and checked in `parseSettings` (`src/config.mts`).

### 2. An override is accepted, but the organization's poller never reads it

An organization's scheduled poller reads its settings from the preset. A repository that follows the preset can override those settings, and `lunamill sync` accepts it, but the poller never reads the override. Nothing says so.

| The repository overrides  | What happens                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `tickets.board`           | The poller reads only the preset's board, so a ticket in Ready on the repository's board never starts a build |
| `tickets.columns.ready`   | The poller looks for the preset's column name, so a renamed column never starts a build                       |
| `tickets.labels.lunamill` | The poller looks for the preset's label, so a ticket with the repository's label is skipped                   |
| `builds.max-per-hour`     | The preset's limit applies                                                                                    |
| `builds.poll-minutes`     | The schedule is the `cron` line in `lunamill-poller.yml`, so it does not change                               |

How far this was checked, with 0.2.2: `lunamill sync` was run with an overridden `board`, `max-per-hour`, and `poll-minutes`, and accepted each. What the poller does with all five is read from `onceEach` and `onceEnv` in `src/poller.mts`, not run. From the repository, the poller takes only `builds.trigger`.

The first three are the worst: the owner approves a ticket, and it waits forever.

This applies only while the organization's poller starts the repository's builds. With `own-server`, the poller reads the repository's own settings.

### 3. Turning off a setting that a preset sets

A repository can replace most of what a preset sets, but turning a setting off works differently for each key, and for some not at all. Two accept `none` and take it for a command.

Seen with 0.2.2, each over a preset that sets the key:

| The repository writes                     | What happens                                                   |
| ----------------------------------------- | -------------------------------------------------------------- |
| `commands.test-one: none`                 | Accepted, as a command called `none`                           |
| `specs.check: none`                       | Accepted, as a command called `none`                           |
| `commands.test-one: []`                   | Off                                                            |
| `commands.coverage: none`                 | Refused: `must be a block of keys`                             |
| `commands.coverage: []`                   | Off                                                            |
| `site: none`                              | Refused: `must be a block of keys`                             |
| `site: []`                                | Refused: `must list at least one site`                         |
| `site: null`                              | Accepted, and the preset's site still applies                  |
| `plugins.refine.mockups: none`            | Refused: `must be a block of keys`                             |
| `plugins.refine.mockups` with `off: true` | Refused: `unknown key`, though it works for a plugin in a list |
| `cloud.allowed-hosts: []`                 | Accepted, and the preset's hosts still apply                   |

- `lunamill config explain` prints `# test-one: none (default)` for a setting that is off, so `none` is what a person would try.
- `tickets.board`, `tickets.columns`, and `specs` already take `none`.
- No way was found to turn off a preset's `site` or `plugins.refine.mockups`.
- `cloud.allowed-hosts` adds to the preset's list, so a repository cannot allow fewer hosts than its organization does. `merge.automatic.deny` adds too, and should keep doing so: it only makes more pull requests wait for a person.

### Where these meet

`tickets.board: none` and `tickets.columns.ready: none` are in the first table, to be accepted. The organization's poller reads the board and the Ready column from the preset, and only `builds.trigger` from the repository. So if either is accepted while the trigger in effect stays `github-action`, the poller can still start builds in a repository that turned them off. This is read from `onceEach` and `triggerInEffect` in `src/poller.mts`, not run.

## Done when

Overrides that are refused today:

- Each override in the first table is accepted, and a preset's value that only made sense with the overridden one no longer applies.
- A repository that writes both halves itself, such as `trigger: manual` with `poll-minutes: 15`, is still refused.
- `lunamill config explain` does not show the dropped value as in effect.
- A poller a repository hosts accepts the lock this writes.
- With `tickets.board: none` or `tickets.columns.ready: none` in a repository, the organization's poller starts no builds there.

Overrides the organization's poller never reads:

- A repository whose builds the organization's poller starts either has its override honored, or is told by `lunamill config check` and `lunamill sync` that it has no effect, with the key and what to do instead.
- The same override is accepted with no warning when `builds.trigger` is `own-server` or `manual`.
- The docs on presets and on the organization's poller say which settings are the organization's.

Turning a setting off:

- One documented way turns off any optional setting a preset sets, and it works for `test-one`, `coverage`, `specs.check`, `site`, and `plugins.refine.mockups`.
- `none` is never taken for a command.
- A repository can allow fewer hosts than its preset, or the docs say why it cannot.
- An override that changes nothing, such as `site: null`, is refused or does what it says.

## Decisions

- **One ticket or three?** One. It holds what were #210 and #211, since one rule for what an override does to a preset's values answers all three.
- **What happens to a preset's value that contradicts an override?** It stops applying, when the line that contradicts it comes from a later layer. A repository's own two lines that contradict are still refused, and so are two lines of one preset.
- **Which reviewers go with a setting?** The preset's `lunamill-ui-reviewer` and `lunamill-design` go with `site: none`, and its `lunamill-e2e-reviewer` with `commands.end-to-end: none`. Otherwise turning either off is refused, the same defect in another place.
- **How is a setting turned off?** `none`, for every optional setting. `pr-review` keeps `false`, a list's single plugin or policy keeps `off: true`, and an empty list means `none`.
- **Can a repository keep some of a preset's hosts and drop others?** No. `none` drops them all, and it can't list its own beside it.
- **Which lists can't be turned off?** `merge.automatic.deny` and `merge.approval-policies`, since a preset uses them to make a person look.
- **Does a line the organization's poller never reads stop the command, or warn?** It stops it. The line can never work, and a warning is easy to miss while an approved ticket waits forever.
- **Does the poller honor the override instead?** No. It reads one board once for every repository.
- **Build order:** this waits on nothing. #212 waits on this.
