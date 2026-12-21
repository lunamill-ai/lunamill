# settings Specification

## Purpose

What `lunamill config check` accepts for `builds.trigger` and `builds.poll-minutes`, the settings that decide how builds start from the board.

## Requirements

### Requirement: The github-action trigger is accepted

Lunamill SHALL behave as this line says: When `lunamill config check` reads `builds.trigger: github-action`, it accepts it.

#### Scenario: The github-action trigger is accepted

- **WHEN** `lunamill config check` reads `builds.trigger: github-action`
- **THEN** it accepts it.

### Requirement: The interval's default

Lunamill SHALL behave as this line says: When `builds.poll-minutes` is not set, it is 5.

#### Scenario: The interval's default

- **WHEN** `builds.poll-minutes` is not set
- **THEN** it is 5.

### Requirement: An interval not allowed

Lunamill SHALL behave as this line says: When `builds.poll-minutes` is anything but 5, 10, 15, 30, or 60, `lunamill config check` fails, naming the key and the values allowed.

#### Scenario: An interval not allowed

- **WHEN** `builds.poll-minutes` is anything but 5, 10, 15, 30, or 60
- **THEN** `lunamill config check` fails, naming the key and the values allowed.

### Requirement: An interval without the schedule

Lunamill SHALL behave as this line says: When `builds.poll-minutes` is set and `builds.trigger` is not `github-action`, `lunamill config check` fails with `builds.poll-minutes needs builds.trigger: github-action`.

#### Scenario: An interval without the schedule

- **WHEN** `builds.poll-minutes` is set and `builds.trigger` is not `github-action`
- **THEN** `lunamill config check` fails with `builds.poll-minutes needs builds.trigger: github-action`.

### Requirement: A moved key at the top level

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A moved key at the top level

- **WHEN** .lunamill/config.yaml has an old name (`builds.runner`, `builds.hosts`, `session-minutes`, `commands.build-setup`, `before-commit` or `build-setup` at the top level, `rules.review-rounds`, `auto-merge`, or `approval-policies` at the top level)
- **THEN** `lunamill config check` prints one line for each old name in the file, `.lunamill/config.yaml: OLD: moved to NEW`, in the file's order, NEW being `cloud.runner`, `cloud.allowed-hosts`, `cloud.max-minutes`, `commands.before-cloud-session`, `commands.before-commit`, `pr-review.rounds`, `merge.automatic`, or `merge.approval-policies` in turn, and exits 1.

### Requirement: Plugins written as a list

Lunamill SHALL behave as this line says: When `plugins` is written as a list, `lunamill config check` fails with `.lunamill/config.yaml: plugins: must be grouped by phase: refine, build, test, conflicts`.

#### Scenario: Plugins written as a list

- **WHEN** `plugins` is written as a list
- **THEN** `lunamill config check` fails with `.lunamill/config.yaml: plugins: must be grouped by phase: refine, build, test, conflicts`.

### Requirement: Specs written as a block

Lunamill SHALL behave as this line says: When `specs` is written as a block, `lunamill config check` accepts the keys `type`, one of `openspec` or `none`, and `check`, and still accepts `specs` written as one word.

#### Scenario: Specs written as a block

- **WHEN** `specs` is written as a block
- **THEN** `lunamill config check` accepts the keys `type`, one of `openspec` or `none`, and `check`, and still accepts `specs` written as one word.

### Requirement: The spec check's default

Lunamill SHALL behave as this line says: When `specs.type` is `openspec` and `specs.check` is not set, `specs.check` is `npx --no-install openspec validate --all --strict --no-interactive`.

#### Scenario: The spec check's default

- **WHEN** `specs.type` is `openspec` and `specs.check` is not set
- **THEN** `specs.check` is `npx --no-install openspec validate --all --strict --no-interactive`.

### Requirement: A spec check without specs

Lunamill SHALL behave as this line says: When `specs.check` is set and `specs.type` is not `openspec`, `lunamill config check` fails with `.lunamill/config.yaml: specs.check needs specs.type: openspec`.

#### Scenario: A spec check without specs

- **WHEN** `specs.check` is set and `specs.type` is not `openspec`
- **THEN** `lunamill config check` fails with `.lunamill/config.yaml: specs.check needs specs.type: openspec`.

### Requirement: Config get specs

Lunamill SHALL behave as this line says: When `lunamill config get specs` runs, it prints `openspec` or `none`, whether `specs` is one word or a block.

#### Scenario: Config get specs

- **WHEN** `lunamill config get specs` runs
- **THEN** it prints `openspec` or `none`, whether `specs` is one word or a block.

### Requirement: Config get the spec check

Lunamill SHALL behave as this line says: When `lunamill config get specs.check` runs, it prints the check command, or `none` when `specs.type` is `none`.

#### Scenario: Config get the spec check

- **WHEN** `lunamill config get specs.check` runs
- **THEN** it prints the check command, or `none` when `specs.type` is `none`.

### Requirement: The schema describes required columns

Lunamill SHALL behave as this line says: In `settings.schema.json`, no state under `tickets.columns` says `Default:`, and the block's description says that with a board all six states are required, from this file or a preset. The schema doesn't require them, since it reads one file and a preset can supply the block (line 5); the settings check does.

#### Scenario: The schema describes required columns

- **WHEN** `settings.schema.json` describes `tickets.columns`
- **THEN** no state under `tickets.columns` says `Default:`, and the block's description says that with a board all six states are required, from this file or a preset. The schema doesn't require them, since it reads one file and a preset can supply the block (line 5); the settings check does.

### Requirement: The hosts a session may reach

Lunamill SHALL behave as this line says: When `.lunamill/config.yaml` sets `cloud.allowed-hosts`, `cloud.allowed-hosts` is a list of host names, empty by default, and `github.com` or a host under it is refused: `.lunamill/config.yaml: cloud.allowed-hosts can't name GitHub: a session in the cloud has no GitHub access`. A host is a name with a dot in it.

#### Scenario: The hosts a session may reach

- **WHEN** `.lunamill/config.yaml` sets `cloud.allowed-hosts`
- **THEN** `cloud.allowed-hosts` is a list of host names, empty by default, and `github.com` or a host under it is refused: `.lunamill/config.yaml: cloud.allowed-hosts can't name GitHub: a session in the cloud has no GitHub access`. A host is a name with a dot in it.

### Requirement: GitHub as a host is named with its file

Lunamill SHALL behave as this line says: When `cloud.allowed-hosts` names GitHub in `.lunamill/config.yaml`, `lunamill sync`, `lunamill config check`, and `lunamill init` print `.lunamill/config.yaml: cloud.allowed-hosts can't name GitHub: a session in the cloud has no GitHub access`.

#### Scenario: GitHub as a host is named with its file

- **WHEN** `cloud.allowed-hosts` names GitHub in `.lunamill/config.yaml`
- **THEN** `lunamill sync`, `lunamill config check`, and `lunamill init` print `.lunamill/config.yaml: cloud.allowed-hosts can't name GitHub: a session in the cloud has no GitHub access`.

### Requirement: One set of words for every reader

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: One set of words for every reader

- **WHEN** one bad value is read by `lunamill sync`, `lunamill config check`, `lunamill init`, `lunamill preset check`, `lunamill preset add`, `lunamill update`, `lunamill init --org`, and the poller
- **THEN** each prints the same words.

### Requirement: The settings files

Lunamill SHALL behave as this line says: When Lunamill reads or writes a repository's settings, they are `.lunamill/config.yaml`, `.lunamill/config.lock`, and `.lunamill/choices.yaml`.

#### Scenario: The settings files

- **WHEN** Lunamill reads or writes a repository's settings
- **THEN** they are `.lunamill/config.yaml`, `.lunamill/config.lock`, and `.lunamill/choices.yaml`.

### Requirement: Version 1 is accepted

Lunamill SHALL behave as this line says: When `lunamill config check` reads `version: 1` in `.lunamill/config.yaml`, it accepts it.

#### Scenario: Version 1 is accepted

- **WHEN** `lunamill config check` reads `version: 1` in `.lunamill/config.yaml`
- **THEN** it accepts it.

### Requirement: Any other version is refused

Lunamill SHALL behave as this line says: When it reads any other version, it fails with `.lunamill/config.yaml: version: must be 1`.

#### Scenario: Any other version is refused

- **WHEN** `lunamill config check` reads any other version
- **THEN** it fails with `.lunamill/config.yaml: version: must be 1`.

### Requirement: Version 2 is refused

Lunamill SHALL behave as this line says: When `lunamill config check` reads `version: 2`, it fails with `.lunamill/config.yaml: version: must be 1`, with no address.

#### Scenario: Version 2 is refused

- **WHEN** `lunamill config check` reads `version: 2`
- **THEN** It fails with `.lunamill/config.yaml: version: must be 1`, with no address.

### Requirement: Old names stop sync and update

Lunamill SHALL behave as this line says: When `lunamill sync` or `lunamill update` reads settings with an old name, it prints the same lines `lunamill config check` prints for them and stops with exit 1, before writing any file.

#### Scenario: Old names stop sync and update

- **WHEN** `lunamill sync` or `lunamill update` reads settings with an old name
- **THEN** it prints the same lines `lunamill config check` prints for them and stops with exit 1, before writing any file.

### Requirement: Config get of an old name

Lunamill SHALL behave as this line says: When `lunamill config get OLD` runs for an old name, it prints `.lunamill/config.yaml: OLD: moved to NEW` and exits 1.

#### Scenario: Config get of an old name

- **WHEN** `lunamill config get OLD` runs for an old name
- **THEN** it prints `.lunamill/config.yaml: OLD: moved to NEW` and exits 1.

### Requirement: The renamed keys keep their values

Lunamill SHALL behave as this line says: When the settings set `cloud.runner`, `cloud.allowed-hosts`, `cloud.max-minutes.KIND`, `merge.automatic.allow`, `deny`, or `commands`, or `merge.approval-policies`, each takes the values, has the default, and fails on the values its old name did, the fault naming the new key.

#### Scenario: The renamed keys keep their values

- **WHEN** the settings set `cloud.runner`, `cloud.allowed-hosts`, `cloud.max-minutes.KIND`, `merge.automatic.allow`, `deny`, or `commands`, or `merge.approval-policies`
- **THEN** each takes the values, has the default, and fails on the values its old name did, the fault naming the new key.

### Requirement: What pr-review set means

Lunamill SHALL behave as this line says: When a spec says `pr-review` is set or on, it means `pr-review.enabled` is true in the settings in effect; not set, or off, means it is not.

#### Scenario: What pr-review set means

- **WHEN** a spec says `pr-review` is set or on
- **THEN** it means `pr-review.enabled` is true in the settings in effect; not set, or off, means it is not.

### Requirement: The schema lists the keys

Lunamill SHALL behave as this line says: When `settings.schema.json` is read, it lists the same keys the code takes, and none of the old names.

#### Scenario: The schema lists the keys

- **WHEN** `settings.schema.json` is read
- **THEN** it lists the same keys the code takes, and none of the old names.

### Requirement: None for a command

Lunamill SHALL behave as this line says: When a key under `commands` other than `ignore` is `none`, it runs nothing, `commands.relock` included, and nothing runs a command named `none`.

#### Scenario: None for a command

- **WHEN** a key under `commands` other than `ignore` is `none`
- **THEN** it runs nothing, `commands.relock` included, and nothing runs a command named `none`.

### Requirement: None for the spec check

Lunamill SHALL behave as this line says: When `specs.check` is `none`, the spec tool's own check runs.

#### Scenario: None for the spec check

- **WHEN** `specs.check` is `none`
- **THEN** the spec tool's own check runs.

### Requirement: None for the site

Lunamill SHALL behave as this line says: When `site` or `site.design-guide` is `none`, it is off.

#### Scenario: None for the site

- **WHEN** `site` or `site.design-guide` is `none`
- **THEN** it is off.

### Requirement: None for a single plugin

Lunamill SHALL behave as this line says: When `plugins.refine.mockups` is `none`, there is no mockups plugin. When `plugins.refine.refiner` or `plugins.test.prover` is `none`, Lunamill's own is used.

#### Scenario: None for a single plugin

- **WHEN** `plugins.refine.mockups` is `none`
- **THEN** there is no mockups plugin. When `plugins.refine.refiner` or `plugins.test.prover` is `none`, Lunamill's own is used.

### Requirement: None with no preset

Lunamill SHALL behave as this line says: When a setting is `none` that "None for a list of plugins" or "None for a list of values" in `presets`, or one of the requirements above, names and no preset sets it, it is accepted and means the same.

#### Scenario: None with no preset

- **WHEN** a setting is `none` that "None for a list of plugins" or "None for a list of values" in `presets`, or one of the requirements above, names and no preset sets it
- **THEN** it is accepted and means the same.
