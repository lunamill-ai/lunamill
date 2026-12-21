## ADDED Requirements

### Requirement: A trigger drops a preset's interval

Lunamill SHALL behave as this line says: When a layer that applies over a preset sets `builds.trigger` to `own-server` or `manual`, that preset's `builds.poll-minutes` does not apply.

#### Scenario: A trigger drops a preset's interval

- **WHEN** a layer that applies over a preset sets `builds.trigger` to `own-server` or `manual`
- **THEN** that preset's `builds.poll-minutes` does not apply.

### Requirement: No board drops what a preset set beside it

Lunamill SHALL behave as this line says: When a layer that applies over a preset sets `tickets.board: none`, that preset's `tickets.columns`, its `session`, `runs-in`, and `cost` under `tickets.fields`, its `builds.trigger`, and its `builds.poll-minutes` do not apply, and `builds.trigger` is `manual` unless a layer over the preset sets it. With a ticket system that has statuses of its own, `tickets.columns` still applies, since those name its statuses.

#### Scenario: No board drops what a preset set beside it

- **WHEN** a layer that applies over a preset sets `tickets.board: none`
- **THEN** that preset's `tickets.columns`, its `session`, `runs-in`, and `cost` under `tickets.fields`, its `builds.trigger`, and its `builds.poll-minutes` do not apply, and `builds.trigger` is `manual` unless a layer over the preset sets it. With a ticket system that has statuses of its own, `tickets.columns` still applies, since those name its statuses.

### Requirement: No ready column drops a preset's trigger

Lunamill SHALL behave as this line says: When a layer that applies over a preset sets `tickets.columns.ready: none`, that preset's `builds.trigger` and `builds.poll-minutes` do not apply, and `builds.trigger` is `manual` unless a layer over the preset sets it.

#### Scenario: No ready column drops a preset's trigger

- **WHEN** a layer that applies over a preset sets `tickets.columns.ready: none`
- **THEN** that preset's `builds.trigger` and `builds.poll-minutes` do not apply, and `builds.trigger` is `manual` unless a layer over the preset sets it.

### Requirement: No site in the repository

Lunamill SHALL behave as this line says: When `.lunamill/config.yaml` sets `site: none`, no preset's site applies, a preset for some folders' included, and neither does a preset's `lunamill-ui-reviewer` or `lunamill-design`.

#### Scenario: No site in the repository

- **WHEN** `.lunamill/config.yaml` sets `site: none`
- **THEN** no preset's site applies, a preset for some folders' included, and neither does a preset's `lunamill-ui-reviewer` or `lunamill-design`.

### Requirement: No end-to-end command over a preset's reviewer

Lunamill SHALL behave as this line says: When a layer that applies over a preset sets `commands.end-to-end: none`, that preset's `lunamill-e2e-reviewer` does not apply.

#### Scenario: No end-to-end command over a preset's reviewer

- **WHEN** a layer that applies over a preset sets `commands.end-to-end: none`
- **THEN** that preset's `lunamill-e2e-reviewer` does not apply.

### Requirement: One layer that contradicts itself

Lunamill SHALL behave as this line says: When one layer sets both halves of a contradiction, such as `.lunamill/config.yaml` with `builds.trigger: manual` and `builds.poll-minutes: 15`, `lunamill sync` and `lunamill config check` refuse it with today's message.

#### Scenario: One layer that contradicts itself

- **WHEN** one layer sets both halves of a contradiction, such as `.lunamill/config.yaml` with `builds.trigger: manual` and `builds.poll-minutes: 15`
- **THEN** `lunamill sync` and `lunamill config check` refuse it with today's message.

### Requirement: None for a list of plugins

Lunamill SHALL behave as this line says: When `.lunamill/config.yaml` writes `none` or `[]` for `plugins.build.builders`, `plugins.build.reviewers`, `plugins.test.reviewers`, or `plugins.conflicts.resolvers`, the role has no plugin, from a preset or built in.

#### Scenario: None for a list of plugins

- **WHEN** `.lunamill/config.yaml` writes `none` or `[]` for `plugins.build.builders`, `plugins.build.reviewers`, `plugins.test.reviewers`, or `plugins.conflicts.resolvers`
- **THEN** the role has no plugin, from a preset or built in.

### Requirement: None for a list of values

Lunamill SHALL behave as this line says: When `.lunamill/config.yaml` writes `none` or `[]` for `cloud.allowed-hosts`, `site.pages`, `site.widths`, `site.hide`, or `site.checks`, no preset's values apply, and the setting has its default.

#### Scenario: None for a list of values

- **WHEN** `.lunamill/config.yaml` writes `none` or `[]` for `cloud.allowed-hosts`, `site.pages`, `site.widths`, `site.hide`, or `site.checks`
- **THEN** no preset's values apply, and the setting has its default.

### Requirement: Two lists that can't be none

Lunamill SHALL behave as this line says: When `.lunamill/config.yaml` writes `none` or `[]` for `merge.automatic.deny` and a preset sets it, `lunamill sync` and `lunamill config check` fail with `.lunamill/config.yaml: merge.automatic.deny: can't be none: NAME's list always applies`. For `merge.approval-policies` the line goes on `; turn one off by name, with off: true`. With two presets it reads `can't be none: NAME's and OTHER's lists always apply`.

#### Scenario: Two lists that can't be none

- **WHEN** `.lunamill/config.yaml` writes `none` or `[]` for `merge.automatic.deny` and a preset sets it
- **THEN** `lunamill sync` and `lunamill config check` fail with `.lunamill/config.yaml: merge.automatic.deny: can't be none: NAME's list always applies`. For `merge.approval-policies` the line goes on `; turn one off by name, with off: true`. With two presets it reads `can't be none: NAME's and OTHER's lists always apply`.

### Requirement: A blank key over a preset's

Lunamill SHALL behave as this line says: When `.lunamill/config.yaml` leaves a key blank that a preset sets, they fail with `.lunamill/config.yaml: KEY: is blank, so NAME's still applies. Write none to turn it off, or take the line out`. For a key that takes no `none`, the line ends `Take the line out`: every key but those "None for a list of plugins", "None for a list of values", and `settings` name, and those that took `none` before, such as `tickets.board`.

#### Scenario: A blank key over a preset's

- **WHEN** `.lunamill/config.yaml` leaves a key blank that a preset sets
- **THEN** they fail with `.lunamill/config.yaml: KEY: is blank, so NAME's still applies. Write none to turn it off, or take the line out`. For a key that takes no `none`, the line ends `Take the line out`: every key but those "None for a list of plugins", "None for a list of values", and `settings` name, and those that took `none` before, such as `tickets.board`.

### Requirement: None in a preset

Lunamill SHALL behave as this line says: When a preset writes `none` for a setting other than one under `commands`, `specs.check`, or one that takes `none` today, such as `tickets.board`, they fail with `NAME: KEY: none: only .lunamill/config.yaml can turn this off`.

#### Scenario: None in a preset

- **WHEN** a preset writes `none` for a setting other than one under `commands`, `specs.check`, or one that takes `none` today, such as `tickets.board`
- **THEN** they fail with `NAME: KEY: none: only .lunamill/config.yaml can turn this off`.

### Requirement: A line the organization's poller never reads

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A line the organization's poller never reads

- **WHEN** a repository's builds are started by its organization's poller and a layer sets `tickets.board`, `tickets.columns.ready`, `tickets.labels.lunamill`, `builds.max-per-hour`, or `builds.poll-minutes` to a value in effect that is not the one the poller reads
- **THEN** `lunamill sync` and `lunamill config check` write nothing, print one line for each such key in that order, and exit 1. The line is `FILE: KEY: is VALUE, but the poller in REPO READS. Take the line out, or set builds.trigger to own-server or manual`. READS is, in key order, `reads board N, so a ticket on yours never starts a build`, `reads the column NAME, so a ticket in yours never starts a build`, `looks for the label NAME, so a ticket with yours never starts a build`, `uses N`, and `runs every N minutes`.

### Requirement: A preset's line the organization's poller never reads

Lunamill SHALL behave as this line says: When the layer that sets such a key is a preset, FILE is that preset's name, and the line says `Take the line out of that preset` in place of `Take the line out`.

#### Scenario: A preset's line the organization's poller never reads

- **WHEN** the layer that sets such a key is a preset
- **THEN** FILE is that preset's name, and the line says `Take the line out of that preset` in place of `Take the line out`.

### Requirement: A line the organization's poller agrees with

Lunamill SHALL behave as this line says: When the value is the one the poller reads, a column's and a label's compared without regard to capitals, "A line the organization's poller never reads" prints nothing for it. It prints nothing for `tickets.board` or `tickets.columns.ready` when the preset the poller reads sets none, and nothing at all when `builds.trigger` in effect is `own-server` or `manual`.

#### Scenario: A line the organization's poller agrees with

- **WHEN** the value is the one the poller reads, a column's and a label's compared without regard to capitals
- **THEN** "A line the organization's poller never reads" prints nothing for it. It prints nothing for `tickets.board` or `tickets.columns.ready` when the preset the poller reads sets none, and nothing at all when `builds.trigger` in effect is `own-server` or `manual`.

### Requirement: What the poller reads, recorded in the lock

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What the poller reads, recorded in the lock

- **WHEN** a preset in a folder of a repository that holds an organization's poller is pinned
- **THEN** the lock records under it, as `poller-reads`, the `board`, `ready`, `label`, `max-per-hour`, and `poll-minutes` that `lunamill-preset.yaml` at the root of that commit gives, defaults included, and "A line the organization's poller never reads" compares with them. For a preset pinned before this, nothing is compared until its pin moves, unless the repository also follows the preset at the root.

## MODIFIED Requirements

### Requirement: A list of values

Lunamill SHALL behave as this line says: When layers set `cloud.allowed-hosts`, `merge.automatic.deny`, `site.pages`, `site.widths`, `site.checks`, or `site.hide`, every value from every layer applies, each once, in layer order, unless `.lunamill/config.yaml` writes `none` or `[]`, as "None for a list of values" and "Two lists that can't be none" say.

#### Scenario: A list of values

- **WHEN** layers set `cloud.allowed-hosts`, `merge.automatic.deny`, `site.pages`, `site.widths`, `site.checks`, or `site.hide`
- **THEN** every value from every layer applies, each once, in layer order, unless `.lunamill/config.yaml` writes `none` or `[]`, as "None for a list of values" and "Two lists that can't be none" say.

### Requirement: A preset and a repository valid alone and not together

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A preset and a repository valid alone and not together

- **WHEN** `.lunamill/config.yaml` and a preset are each valid alone and not together, such as a preset that lists `lunamill-ui-reviewer` in a repository with no `site` line
- **THEN** `lunamill config check` fails as today. One that writes `site: none` is accepted, as "No site in the repository" says.
