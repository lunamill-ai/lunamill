## ADDED Requirements

### Requirement: A line the organization's hosted poller never reads

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A line the organization's hosted poller never reads

- **WHEN** a repository's `builds.trigger` in effect is `own-server` and it follows its organization's preset
- **THEN** "A line the organization's poller never reads", "A preset's line the organization's poller never reads", and "What the poller reads, recorded in the lock" apply as they do with `github-action`, for `tickets.board`, `tickets.columns.ready`, `tickets.labels.lunamill`, and `builds.max-per-hour`, with `the poller ORG hosts` where the line says `the poller in REPO`, ORG being the repository's owner. No line is printed for `builds.poll-minutes`. With `own-server` under any other preset, nothing is printed.

### Requirement: The way out the line names

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The way out the line names

- **WHEN** either trigger prints such a line
- **THEN** it ends `Take the line out, or set builds.trigger to manual`, or `Take the line out of that preset, or set builds.trigger to manual`.

## MODIFIED Requirements

### Requirement: A line the organization's poller never reads

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A line the organization's poller never reads

- **WHEN** a repository's builds are started by its organization's poller and a layer sets `tickets.board`, `tickets.columns.ready`, `tickets.labels.lunamill`, `builds.max-per-hour`, or `builds.poll-minutes` to a value in effect that is not the one the poller reads
- **THEN** `lunamill sync` and `lunamill config check` write nothing, print one line for each such key in that order, and exit 1. The line is `FILE: KEY: is VALUE, but the poller in REPO READS. Take the line out, or set builds.trigger to manual`. READS is, in key order, `reads board N, so a ticket on yours never starts a build`, `reads the column NAME, so a ticket in yours never starts a build`, `looks for the label NAME, so a ticket with yours never starts a build`, `uses N`, and `runs every N minutes`.

### Requirement: A line the organization's poller agrees with

Lunamill SHALL behave as this line says: When the value is the one the poller reads, a column's and a label's compared without regard to capitals, "A line the organization's poller never reads" prints nothing for it. It prints nothing for `tickets.board` or `tickets.columns.ready` when the preset the poller reads sets none, and nothing at all when `builds.trigger` in effect is `manual`.

#### Scenario: A line the organization's poller agrees with

- **WHEN** the value is the one the poller reads, a column's and a label's compared without regard to capitals
- **THEN** "A line the organization's poller never reads" prints nothing for it. It prints nothing for `tickets.board` or `tickets.columns.ready` when the preset the poller reads sets none, and nothing at all when `builds.trigger` in effect is `manual`.
