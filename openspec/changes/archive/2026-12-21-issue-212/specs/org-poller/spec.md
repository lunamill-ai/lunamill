## ADDED Requirements

### Requirement: The hosted poller for an organization

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The hosted poller for an organization

- **WHEN** the hosted poller starts with `LUNAMILL_SERVES=ORG`, an organization's name
- **THEN** it logs `ready-poller started for ORG`, and at every pass reads `lunamill-preset.yaml` on the default branch of `ORG/lunamill-config` through the code host. It takes the ticket system, the board, the ready column, the lunamill label, and `builds.max-per-hour` from it, and the board's owner is ORG. It never uses a preset it read at an earlier pass.

### Requirement: Settings of the preset the hosted poller does not use

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Settings of the preset the hosted poller does not use

- **WHEN** that preset holds a key the poller's version does not know, or any value in a setting other than those "The hosted poller for an organization" names
- **THEN** the poller reads the settings "The hosted poller for an organization" names and polls as usual.

### Requirement: The settings line of an organization's hosted poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The settings line of an organization's hosted poller

- **WHEN** it first reads the preset, and at each pass where the board, the ready column, the label, or the cap differ from the last it logged
- **THEN** it logs `config from lunamill-preset.yaml in ORG/lunamill-config on BRANCH: board N, ready column "COLUMN", label "LABEL", MAX builds an hour in each repository`.

### Requirement: Repositories the organization's hosted poller leaves

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Repositories the organization's hosted poller leaves

- **WHEN** a pass has read the preset
- **THEN** it reads the board once, and for each repository with a ticket in the ready column reads that repository's lock and config on its default branch. A repository whose owner is not ORG is left, with `OWNER/NAME: is not one of ORG's repositories, so its tickets are left`. One of ORG's that does not follow its organization's preset is left, with `OWNER/NAME: follows no preset of ORG/lunamill-config, so its tickets are left`. So is one with no lock, once the code host has answered for the repository itself.

### Requirement: Repositories the organization's hosted poller starts

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Repositories the organization's hosted poller starts

- **WHEN** a repository of ORG's follows its organization's preset
- **THEN** the poller reads its `builds.trigger` in effect as "A repository that sets its own trigger" reads it. With `own-server` it makes the pass `lunamill poller --once --preset FILE` makes for one repository: the same tickets, order, blockers, hourly cap for that repository, start note, and comment when a build cannot start, each log line after `OWNER/NAME: `.

### Requirement: Another trigger, for the organization's hosted poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Another trigger, for the organization's hosted poller

- **WHEN** the trigger is another value
- **THEN** the repository is left with `OWNER/NAME: builds.trigger is VALUE there, so its tickets are left`. When it can't be told, the repository is left with `OWNER/NAME: builds.trigger can't be read there, so its tickets are left`.

### Requirement: A left repository is logged once

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A left repository is logged once

- **WHEN** a line of "Repositories the organization's hosted poller leaves" or "Another trigger, for the organization's hosted poller" was the last one logged for that repository
- **THEN** the poller does not log it again until the line for that repository changes or the poller restarts.

### Requirement: A repository the hosted poller can't read

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A repository the hosted poller can't read

- **WHEN** one repository's tickets can't be read, its lock can't be read or parsed, or it has no lock and the code host answers 404 for the repository itself
- **THEN** the poller logs `OWNER/NAME: read failed (1 in a row): REASON`, serves the others, and does not count it toward the slower retry.

### Requirement: The heartbeat of an organization's hosted poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The heartbeat of an organization's hosted poller

- **WHEN** an hour has passed since its last heartbeat, or since it started when it has logged none
- **THEN** it logs `heartbeat: N repositories with a ticket in Ready`, `1 repository` for one, and while a reason not to poll holds, `heartbeat: not polling: REASON`.

### Requirement: No preset to poll by

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No preset to poll by

- **WHEN** `ORG/lunamill-config` has no `lunamill-preset.yaml` on its default branch
- **THEN** the reason not to poll is `no lunamill-preset.yaml in ORG/lunamill-config on BRANCH yet. An owner of ORG runs lunamill init --org`.

### Requirement: A preset with a fault

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A preset with a fault

- **WHEN** the preset has a fault in a setting "The hosted poller for an organization" names, a ready column of `none` included
- **THEN** the reason is `lunamill-preset.yaml in ORG/lunamill-config on BRANCH: ` and the fault as `lunamill preset check` words it after the file's name. When it sets no board, the reason is `tickets.board is not set in lunamill-preset.yaml in ORG/lunamill-config on BRANCH`.

### Requirement: How an organization's hosted poller logs a reason

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: How an organization's hosted poller logs a reason

- **WHEN** a reason of "No preset to poll by" or "A preset with a fault" holds, or the preset or the board can't be read
- **THEN** the poller logs it as "How the hosted poller logs a reason not to poll" and "A failed read of the lock" say for a repository's lock.

### Requirement: The schedule and the hosted poller start no ticket twice

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The schedule and the hosted poller start no ticket twice

- **WHEN** a repository follows its organization's preset
- **THEN** `lunamill poller --once --preset FILE` starts its tickets only with `github-action` in effect or a trigger it can't tell, and the hosted poller only with `own-server`, so no ticket is started by both.

### Requirement: No cron line to check without a schedule

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No cron line to check without a schedule

- **WHEN** `lunamill preset check` runs where `.github/workflows/lunamill-poller.yml` is beside a preset whose `builds.trigger` is not `github-action`
- **THEN** it prints no line about that file's `cron`.
