# telemetry-setting Specification

## Purpose

A repository's `telemetry` setting: how it is read, and what a repository that sets it keeps from being recorded and sent, on a machine and in the cloud.

## Requirements

### Requirement: What telemetry that is off, and config that can't be read, are

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What telemetry that is off, and config that can't be read, are

- **WHEN** the requirements of this capability say a repository's telemetry is off, or that its config can't be read
- **THEN** A repository's telemetry is off when the config in effect at a checkout's root, read from its lock as every command reads it, has `telemetry.enabled: false`. Its config can't be read when the root holds `.lunamill/config.yaml` and the lock is missing, not YAML, from an earlier release, or stale against the config files.

### Requirement: Telemetry written nowhere

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Telemetry written nowhere

- **WHEN** `telemetry` is written nowhere
- **THEN** the config in effect has `telemetry.enabled: true` and `telemetry.detail: skills`, and every command records and sends as it does today.

### Requirement: The one-line form and the block

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The one-line form and the block

- **WHEN** `.lunamill/config.yaml` or a preset writes `telemetry: true` or `telemetry: false`
- **THEN** it is read as `enabled: true` or `enabled: false`. Written as a block, it takes `enabled`, `true` or `false` with `true` the default, and `detail`, `skills` or `stages` with `skills` the default.

### Requirement: Each key taken on its own

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Each key taken on its own

- **WHEN** a preset and `.lunamill/config.yaml` both write `telemetry`
- **THEN** `enabled` and `detail` are each taken from the file that writes them, the repository's own over the preset's. A preset's `telemetry: false` under the repository's `telemetry: true` gives `enabled: true`, and under the repository's `telemetry: { detail: stages }` gives `enabled: false` and `detail: stages`.

### Requirement: A telemetry value that is none of these

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A telemetry value that is none of these

- **WHEN** `telemetry` is anything but `true`, `false`, or a block that holds `enabled` or `detail`, such as `off`, `telemetry:` with nothing after it, or `{}`
- **THEN** every command that reads the config files, `lunamill config check` included, fails with `.lunamill/config.yaml: telemetry: must be true, false, or a block of enabled and detail: write telemetry: false to turn it off`.

### Requirement: A telemetry key that is not valid

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A telemetry key that is not valid

- **WHEN** `telemetry.enabled` is not `true` or `false`
- **THEN** they fail with `.lunamill/config.yaml: telemetry.enabled: must be true or false`. When `telemetry.detail` is not `skills` or `stages`, they fail with `.lunamill/config.yaml: telemetry.detail: must be skills or stages`.

### Requirement: Config get on telemetry

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Config get on telemetry

- **WHEN** `lunamill config get` runs for `telemetry`
- **THEN** it prints `on` or `off` from `enabled`. For `telemetry.enabled` it prints `true` or `false`, and for `telemetry.detail`, `skills` or `stages`.

### Requirement: The schema offers telemetry

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The schema offers telemetry

- **WHEN** an editor reads `settings.schema.json`
- **THEN** it offers `telemetry` as a boolean, or an object with at least one of `enabled`, a boolean, and `detail`, `skills` or `stages`, described "Whether usage about this repository may be sent to lunamill.ai, and how much below each stage. Default: true, with detail skills."

### Requirement: A command's own events where telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A command's own events where telemetry is off

- **WHEN** a `lunamill ticket` or `lunamill pr` command runs in a checkout whose telemetry is off, on a machine that holds a key
- **THEN** it writes no event of its own to the queue and sends none: no `ticket.status`, `pr.state`, `pr.ticket`, or `ci.run`.

### Requirement: A command's own events where the config can't be read

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A command's own events where the config can't be read

- **WHEN** a `lunamill ticket` or `lunamill pr` command would record an event in a checkout whose config can't be read
- **THEN** it records and sends nothing.

### Requirement: Turning it on sends nothing by itself

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Turning it on sends nothing by itself

- **WHEN** the telemetry of the repository an event is about is on, and the machine holds no key, or `DO_NOT_TRACK` or `LUNAMILL_TELEMETRY=off` turns telemetry off
- **THEN** nothing is recorded or sent, as today.

### Requirement: Outside a repository that uses Lunamill

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Outside a repository that uses Lunamill

- **WHEN** a command runs outside a repository, or in a checkout whose root holds no `.lunamill/config.yaml`, with no `LUNAMILL_LOCK` or `LUNAMILL_CONFIG` set
- **THEN** it records and sends as today.

### Requirement: Events that were already waiting

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Events that were already waiting

- **WHEN** a machine's queue holds events from before a repository's telemetry went off
- **THEN** the next send made for a repository whose telemetry is on, by a command in any checkout, sends them. `lunamill telemetry flush` run in the repository that is off refuses, as "Flush where telemetry is off" says.

### Requirement: Detail stages leaves out runs and agents

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Detail stages leaves out runs and agents

- **WHEN** the config in effect for the repository an event is about has `telemetry.detail: stages`
- **THEN** no event of type `run.started` or `run.ended` is written to the queue or sent, a `session.request` is recorded with its `data.agent` null, and every other event is recorded as before, from a machine or from a cloud run's Publish.

### Requirement: Status where telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Status where telemetry is off

- **WHEN** `lunamill telemetry status` runs in a checkout whose telemetry is off, and the environment does not turn telemetry off
- **THEN** its first line is `Off: telemetry is false in this repository's config.`, and its other lines are as today.

### Requirement: Status when more than one thing turns it off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Status when more than one thing turns it off

- **WHEN** the environment turns telemetry off and so does the checkout's config
- **THEN** the first line of `lunamill telemetry status` names the environment, as today. When the checkout's telemetry is off and there is no key, it names the config.

### Requirement: Status where the config can't be read

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Status where the config can't be read

- **WHEN** `lunamill telemetry status` runs in a checkout whose config can't be read, and the environment does not turn telemetry off
- **THEN** its first line is `Off: ` followed by the message any command prints for that lock, with nothing added, such as `Off: .lunamill/config.lock is missing. Run: lunamill sync`.

### Requirement: Status outside a repository that uses Lunamill

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Status outside a repository that uses Lunamill

- **WHEN** `lunamill telemetry status` runs outside a repository, or in a checkout whose root holds no `.lunamill/config.yaml`, with no `LUNAMILL_LOCK` or `LUNAMILL_CONFIG` set
- **THEN** it prints what it prints today.

### Requirement: Flush where telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Flush where telemetry is off

- **WHEN** `lunamill telemetry flush` runs in a checkout whose telemetry is off or whose config can't be read
- **THEN** it sends nothing, prints `✗ Telemetry is off. lunamill telemetry status says why.`, and exits 1.

### Requirement: A cloud run's Publish where telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A cloud run's Publish where telemetry is off

- **WHEN** a cloud run's Publish runs with `LUNAMILL_TELEMETRY_TOKEN` set and the default branch's telemetry is off
- **THEN** it sends no event, keeps no `unsent` folder, and prints no `Usage not sent` line.
