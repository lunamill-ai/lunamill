# org-poller Specification

## Purpose

The one poller for an organization's board: `lunamill poller --once --preset FILE`, Lunamill's `poller.yml` that runs it from the organization's `lunamill-config` repository, how a new release reaches that repository's `lunamill-poller.yml`, and the check of its schedule.

## Requirements

### Requirement: A pass from a preset

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A pass from a preset

- **WHEN** `lunamill poller --once --preset FILE` runs
- **THEN** it reads the ticket system, the board, the columns, the labels, and `builds.max-per-hour` from FILE, takes the board's owner from `GITHUB_REPOSITORY`, and reads the board once. For each repository with a ticket in the ready column it makes today's pass for that repository: the same tickets, order, blockers, hourly cap for that repository, start note, and comment when a build cannot start, as in a repository with no `lunamill.yml` or one the App is not installed on.

### Requirement: Lunamill's poller.yml

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Lunamill's poller.yml

- **WHEN** a workflow file that calls `poller.yml` runs on its poller's schedule
- **THEN** `poller.yml`, in Lunamill's repository, runs line 16's command for `lunamill-preset.yaml` on the schedule of the file that calls it, with a token of the App's for every repository of the installation. Two passes never overlap.

### Requirement: A new release reaches lunamill-poller.yml

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A new release reaches lunamill-poller.yml

- **WHEN** `poller.yml` runs on its `0 1 * * *` schedule or by hand
- **THEN** On its `0 1 * * *` schedule and by hand, `poller.yml` runs `lunamill update --pull-requests`, which in a checkout with `.github/workflows/lunamill-poller.yml` and no `.lunamill/config.yaml` does only this: when that file names a release older than the newest, it opens one pull request that rewrites the version after `poller.yml@v`, with the branch, title, description, and `is still open` and `was closed` lines an update of Lunamill has today. `lunamill update` there prints `Lunamill OLD → NEW` and rewrites the file.

### Requirement: The cron line and the interval

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The cron line and the interval

- **WHEN** `lunamill preset check` runs where `.github/workflows/lunamill-poller.yml` is beside a preset
- **THEN** `lunamill preset check` fails when the first `cron` line of `.github/workflows/lunamill-poller.yml` beside a preset is not the one `builds.poll-minutes` gives: `✗ .github/workflows/lunamill-poller.yml runs on "*/5 * * * *", and builds.poll-minutes is 30. Write "*/30 * * * *" there.`

### Requirement: A repository that sets its own trigger

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A repository that sets its own trigger

- **WHEN** `lunamill poller --once --preset FILE` comes to a repository with a ticket in the ready column
- **THEN** before that repository's pass it reads the repository's `.lunamill/config.yaml` on its default branch and, when the file sets no `builds.trigger` of its own, its `.lunamill/config.lock` there, whose settings in effect give the trigger from the presets it pins, with the choices where two disagree, else `manual`. When the trigger is a value other than `github-action`, it starts none of the repository's tickets and logs `OWNER/NAME: builds.trigger is VALUE there, so its tickets are left`, with no warning mark. A repository is polled, and gets today's comment when its build cannot start, when its settings file is missing or cannot be read, or when the file sets no trigger and its lock is missing, cannot be read, records no settings, or does not pin a preset the file lists.

### Requirement: The poller reads a preset that leaves settings out

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The poller reads a preset that leaves settings out

- **WHEN** `lunamill poller --once --preset FILE` reads a preset "A preset that leaves out the board" to "Part of site, or of coverage" describe
- **THEN** it does not refuse it for what is left out.

### Requirement: The poller words a fault as the check does

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The poller words a fault as the check does

- **WHEN** FILE has any other fault "Preset check refuses a value that is not valid", "A preset in the older version", or "A preset's file that is not YAML" describes, or one only a preset has
- **THEN** a pass prints after the time the first line `lunamill preset check` prints for it, without that line's advice after a fault only a preset has, and exits 1.

### Requirement: An interval the poller cannot run on

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: An interval the poller cannot run on

- **WHEN** the preset's `builds.poll-minutes` is not one of the values allowed
- **THEN** `lunamill preset check` prints the message "Preset check refuses a value that is not valid" gives for it and no line about `.github/workflows/lunamill-poller.yml`.

### Requirement: The organization's poller reads the old layout

Lunamill SHALL behave as this line says: When `lunamill poller --once --preset FILE` reads a repository's own trigger and its default branch has no `.lunamill/config.yaml`, it reads `.claude/lunamill.yaml` and `.claude/lunamill.lock` there instead, and otherwise behaves as it does for `.lunamill/`.

#### Scenario: The organization's poller reads the old layout

- **WHEN** `lunamill poller --once --preset FILE` reads a repository's own trigger and its default branch has no `.lunamill/config.yaml`
- **THEN** It reads `.claude/lunamill.yaml` and `.claude/lunamill.lock` there instead, and otherwise behaves as it does for `.lunamill/`.

### Requirement: A repository that left the board

Lunamill SHALL behave as this line says: When a repository's own config sets `tickets.board: none` or `tickets.columns.ready: none` and no `builds.trigger`, `lunamill poller --once --preset FILE` starts none of its tickets and logs the line "A repository that sets its own trigger" gives, with `manual`.

#### Scenario: A repository that left the board

- **WHEN** a repository's own config sets `tickets.board: none` or `tickets.columns.ready: none` and no `builds.trigger`
- **THEN** `lunamill poller --once --preset FILE` starts none of its tickets and logs the line "A repository that sets its own trigger" gives, with `manual`.

### Requirement: The poller's update is made on GitHub

Lunamill SHALL behave as this line says: When `poller.yml`'s update job runs, its step gives `lunamill update --pull-requests` the App's slug as `LUNAMILL_APP_SLUG`, so the commit of the pull request that raises `lunamill-poller.yml` is made on GitHub as the `updates` requirements from "The App's commit is made on GitHub" to "What a commit made on GitHub prints" say.

#### Scenario: The poller's update is made on GitHub

- **WHEN** `poller.yml`'s update job runs
- **THEN** its step gives `lunamill update --pull-requests` the App's slug as `LUNAMILL_APP_SLUG`, so the commit of the pull request that raises `lunamill-poller.yml` is made on GitHub as the `updates` requirements from "The App's commit is made on GitHub" to "What a commit made on GitHub prints" say.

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
