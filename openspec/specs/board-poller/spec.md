# board-poller Specification

## Purpose

How the poller starts builds from the board: one pass for a scheduled run, the schedule `lunamill sync` writes for it into `.github/workflows/lunamill.yml`, and the hourly cap on builds that the poller you host and the scheduled one both keep.

## Requirements

### Requirement: One pass of the poller

Lunamill SHALL behave as this line says: When `lunamill poller --once` runs, it reads the board once, starts a build for each Ready ticket as the hosted poller does, and exits 0.

#### Scenario: One pass of the poller

- **WHEN** `lunamill poller --once` runs
- **THEN** it reads the board once, starts a build for each Ready ticket as the hosted poller does, and exits 0.

### Requirement: A pass that cannot read

Lunamill SHALL behave as this line says: When `lunamill poller --once` cannot read the board or the tickets, it prints why and exits 1, so the scheduled run shows as failed. With `--preset FILE`, only a board it cannot read does so: a repository whose tickets it cannot read is logged under the repository's name, as a warning in a workflow's run, and fails nothing.

#### Scenario: A pass that cannot read

- **WHEN** `lunamill poller --once` cannot read the board or the tickets
- **THEN** it prints why and exits 1, so the scheduled run shows as failed. With `--preset FILE`, only a board it cannot read does so: a repository whose tickets it cannot read is logged under the repository's name, as a warning in a workflow's run, and fails nothing.

### Requirement: Nothing to poll

Lunamill SHALL behave as this line says: When the settings have no `tickets.board`, or the Ready column is `none`, `lunamill poller --once` prints which, and exits 1 without reading anything.

#### Scenario: Nothing to poll

- **WHEN** the settings have no `tickets.board`, or the Ready column is `none`
- **THEN** `lunamill poller --once` prints which, and exits 1 without reading anything.

### Requirement: What a pass reads

Lunamill SHALL behave as this line says: When `lunamill poller --once` runs without `--preset`, it reads the repository, `tickets.board`, and the Ready column from `.lunamill/config.yaml`, and the token from `LUNAMILL_BOARD_TOKEN`. With `--preset FILE` it reads the board and the Ready column from FILE and the board's owner from `GITHUB_REPOSITORY`, as `org-poller` says, and the token the same way.

#### Scenario: What a pass reads

- **WHEN** `lunamill poller --once` runs without `--preset`
- **THEN** it reads the repository, `tickets.board`, and the Ready column from `.lunamill/config.yaml`, and the token from `LUNAMILL_BOARD_TOKEN`. With `--preset FILE` it reads the board and the Ready column from FILE and the board's owner from `GITHUB_REPOSITORY`, as `org-poller` says, and the token the same way.

### Requirement: The scheduled workflow is written

Lunamill SHALL behave as this line says: When `lunamill sync` runs with `builds.trigger: github-action`, and the lock records no preset whose repository runs the poller, it writes the poller's `cron` line into `.github/workflows/lunamill.yml`, whose poller job runs `lunamill poller --once` every `builds.poll-minutes` minutes and can be run by hand. With such a preset it writes no `cron` line for the poller, and the poller's job is off.

#### Scenario: The scheduled workflow is written

- **WHEN** `lunamill sync` runs with `builds.trigger: github-action`, and the lock records no preset whose repository runs the poller
- **THEN** it writes the poller's `cron` line into `.github/workflows/lunamill.yml`, whose poller job runs `lunamill poller --once` every `builds.poll-minutes` minutes and can be run by hand. With such a preset it writes no `cron` line for the poller, and the poller's job is off.

### Requirement: The scheduled workflow is deleted

Lunamill SHALL behave as this line says: When `lunamill sync` runs with any other trigger, it writes no `cron` line for the poller into `.github/workflows/lunamill.yml`, and the poller's job is off.

#### Scenario: The scheduled workflow is deleted

- **WHEN** `lunamill sync` runs with any other trigger
- **THEN** it writes no `cron` line for the poller into `.github/workflows/lunamill.yml`, and the poller's job is off.

### Requirement: Poller runs do not overlap

Lunamill SHALL behave as this line says: When a poller run starts while the previous poller run is still running, it waits for that one to finish. Each build it starts is a separate run of `lunamill.yml`, so builds run in parallel.

#### Scenario: Poller runs do not overlap

- **WHEN** a poller run starts while the previous poller run is still running
- **THEN** it waits for that one to finish. Each build it starts is a separate run of `lunamill.yml`, so builds run in parallel.

### Requirement: The hourly cap

Lunamill SHALL behave as this line says: When `builds.max-per-hour` is set, or left at its default of 20, neither poller starts a build while that many have started in the past hour, counted from the start events on the repository's labeled tickets, and its log reads `REF waits: MAX builds started in the last hour (builds.max-per-hour)`.

#### Scenario: The hourly cap

- **WHEN** `builds.max-per-hour` is set, or left at its default of 20
- **THEN** neither poller starts a build while that many have started in the past hour, counted from the start events on the repository's labeled tickets, and its log reads `REF waits: MAX builds started in the last hour (builds.max-per-hour)`.

### Requirement: The cap across a restart

Lunamill SHALL behave as this line says: When the hosted poller restarts, builds it started in the past hour still count toward the cap.

#### Scenario: The cap across a restart

- **WHEN** the hosted poller restarts
- **THEN** builds it started in the past hour still count toward the cap.

### Requirement: The cap's setting is checked

Lunamill SHALL behave as this line says: When `builds.max-per-hour` is not a whole number of 1 or more, `lunamill config check` fails with `.lunamill/config.yaml: builds.max-per-hour: must be a whole number, 1 or more`. It is accepted with any trigger.

#### Scenario: The cap's setting is checked

- **WHEN** `builds.max-per-hour` is not a whole number of 1 or more
- **THEN** `lunamill config check` fails with `.lunamill/config.yaml: builds.max-per-hour: must be a whole number, 1 or more`. It is accepted with any trigger.

### Requirement: The poller starts in the board's order

Lunamill SHALL behave as this line says: When several labeled tickets are in the ready column, the poller starts them by their cards' rank, the order the board shows them unsorted, top first, and by key where two ranks are equal. If a GitHub Project's API does not keep that order, GitHub's adapter gives every card the same rank, so on GitHub the poller starts them by key.

#### Scenario: The poller starts in the board's order

- **WHEN** several labeled tickets are in the ready column
- **THEN** the poller starts them by their cards' rank, the order the board shows them unsorted, top first, and by key where two ranks are equal. If a GitHub Project's API does not keep that order, GitHub's adapter gives every card the same rank, so on GitHub the poller starts them by key.

### Requirement: The hosted poller reads the settings

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The hosted poller reads the settings

- **WHEN** the hosted poller (`lunamill poller`, without `--once`) makes a pass
- **THEN** it reads `.lunamill/config.lock` from the repository's default branch through GitHub, with `LUNAMILL_BOARD_TOKEN`, and takes the board, the ready column, the lunamill label, `builds.max-per-hour`, `builds.trigger`, and the ticket system from the settings recorded there, as `lunamill poller --once` takes them from a checkout; every other column keeps its default, as with `--once`. It reads the file again at every pass, and the board's owner is the repository's owner.

### Requirement: The hosted poller names its repository

Lunamill SHALL behave as this line says: When the hosted poller starts, it logs `ready-poller started for OWNER/NAME`.

#### Scenario: The hosted poller names its repository

- **WHEN** the hosted poller starts
- **THEN** it logs `ready-poller started for OWNER/NAME`.

### Requirement: The hosted poller logs the settings it read

Lunamill SHALL behave as this line says: When the hosted poller first reads the settings, and at each pass where the board, the ready column, the label, or the cap differ from the last it logged, it logs `config from FILE on BRANCH: board N, ready column "COLUMN", label "LABEL", MAX builds an hour`, BRANCH being the default branch.

#### Scenario: The hosted poller logs the settings it read

- **WHEN** the hosted poller first reads the settings, and at each pass where the board, the ready column, the label, or the cap differ from the last it logged
- **THEN** it logs `config from FILE on BRANCH: board N, ready column "COLUMN", label "LABEL", MAX builds an hour`, BRANCH being the default branch.

### Requirement: The hosted poller names variables it no longer reads

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The hosted poller names variables it no longer reads

- **WHEN** the hosted poller starts with any of `LUNAMILL_BOARD_OWNER`, `LUNAMILL_BOARD_NUMBER`, `LUNAMILL_READY_COLUMN`, `LUNAMILL_LABEL`, and `LUNAMILL_MAX_PER_HOUR` set to more than spaces
- **THEN** it reads none of them, and logs once, before its first `settings from` line, `NAMES are no longer read: the config on BRANCH is. Take them out of the poller's environment.`, NAMES being those set, in that order, joined by `, `, and `is` in place of `are` and `it` in place of `them` for one.

### Requirement: No lock on the default branch

Lunamill SHALL behave as this line says: When the default branch has no `.lunamill/config.lock`, the hosted poller starts nothing and its reason is `no .lunamill/config.lock on BRANCH yet. Merge the pull request that sets Lunamill up.`

#### Scenario: No lock on the default branch

- **WHEN** the default branch has no `.lunamill/config.lock`
- **THEN** the hosted poller starts nothing and its reason is `no .lunamill/config.lock on BRANCH yet. Merge the pull request that sets Lunamill up.`

### Requirement: A trigger other than own-server

Lunamill SHALL behave as this line says: When the settings' `builds.trigger` is not `own-server`, the hosted poller starts nothing and its reason is `builds.trigger is VALUE on BRANCH, not own-server`.

#### Scenario: A trigger other than own-server

- **WHEN** the settings' `builds.trigger` is not `own-server`
- **THEN** the hosted poller starts nothing and its reason is `builds.trigger is VALUE on BRANCH, not own-server`.

### Requirement: No board in the settings

Lunamill SHALL behave as this line says: When the settings have no `tickets.board`, the hosted poller starts nothing and its reason is `tickets.board is not set on BRANCH`.

#### Scenario: No board in the settings

- **WHEN** the settings have no `tickets.board`
- **THEN** the hosted poller starts nothing and its reason is `tickets.board is not set on BRANCH`.

### Requirement: A setting the hosted poller cannot read

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A setting the hosted poller cannot read

- **WHEN** a setting the hosted poller uses can't be read, a ready column of `none` included
- **THEN** it starts nothing and its reason is `.lunamill/config.lock on BRANCH: ` and the fault as `lunamill config check` words it after the file's name, such as `builds.max-per-hour: must be a whole number, 1 or more`. When the lock's `version:` differs from the poller's own version, the reason ends ` (written by Lunamill LOCK, and this poller is OWN: run ghcr.io/lunamill-ai/lunamill-poller:LOCK)`.

### Requirement: Settings the hosted poller does not use

Lunamill SHALL behave as this line says: When the lock holds a key the poller's version does not know, or any value, even one it would refuse, in a setting other than those "The hosted poller reads the settings" names, the hosted poller reads the settings that requirement names and polls as usual.

#### Scenario: Settings the hosted poller does not use

- **WHEN** the lock holds a key the poller's version does not know, or any value, even one it would refuse, in a setting other than those "The hosted poller reads the settings" names
- **THEN** the hosted poller reads the settings that requirement names and polls as usual.

### Requirement: How the hosted poller logs a reason not to poll

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: How the hosted poller logs a reason not to poll

- **WHEN** one of "No lock on the default branch", "A trigger other than own-server", "No board in the settings", and "A setting the hosted poller cannot read" holds
- **THEN** the hosted poller logs `not polling: REASON` at the first pass where it holds and at each pass where the reason changes, not at every pass, and while it holds the hourly heartbeat reads `heartbeat: not polling: REASON`. A pass that read the lock and polls nothing resets the count toward the slower retry to 0, so it reads again a minute later and starts at the first pass after the reason clears. A pass that goes on to poll leaves the count to the read of the board, as before.

### Requirement: No settings from an earlier pass

Lunamill SHALL behave as this line says: When the hosted poller can't read the settings, it never uses settings it read at an earlier pass.

#### Scenario: No settings from an earlier pass

- **WHEN** the hosted poller can't read the settings
- **THEN** it never uses settings it read at an earlier pass.

### Requirement: A failed read of the lock

Lunamill SHALL behave as this line says: When reading `.lunamill/config.lock` fails, other than the file not being there, the hosted poller logs `read failed (N in a row): ERROR`, starts nothing, and counts it toward the slower retry, as a failed read of the board does.

#### Scenario: A failed read of the lock

- **WHEN** reading `.lunamill/config.lock` fails, other than the file not being there
- **THEN** the hosted poller logs `read failed (N in a row): ERROR`, starts nothing, and counts it toward the slower retry, as a failed read of the board does.

### Requirement: Init prints the poller's two variables

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Init prints the poller's two variables

- **WHEN** `lunamill init` ends a run with builds from the board on and `builds.trigger: own-server`
- **THEN** the poller's step under "Left to do" lists `LUNAMILL_SERVES=OWNER/NAME` and `LUNAMILL_BOARD_TOKEN=the access token you just made`, and no other variable. Where the organization's App reaches the repository, so `init` asks for no access token, it lists these in place of `LUNAMILL_BOARD_TOKEN`, ID being the value of the organization's variable `LUNAMILL_APP_CLIENT_ID`: `LUNAMILL_APP_CLIENT_ID=ID`, `LUNAMILL_APP_PRIVATE_KEY=a new private key, which an owner of OWNER generates on the App's page, listed at:`, and under it the page of the organization's Apps, `https://github.com/organizations/OWNER/settings/apps` on GitHub. Then comes the line `It reads the rest from your config once this pull request merges.` when init opened its pull request, and `It reads the rest from your config once they are on BRANCH.` when it did not.

### Requirement: The hosted poller reads the old lock

Lunamill SHALL behave as this line says: When the hosted poller reads a repository's settings and the default branch has no `.lunamill/config.lock`, it reads `.claude/lunamill.lock` there instead, and FILE in its log line and its faults is the file it read.

#### Scenario: The hosted poller reads the old lock

- **WHEN** the hosted poller reads a repository's settings and the default branch has no `.lunamill/config.lock`
- **THEN** It reads `.claude/lunamill.lock` there instead, and FILE in its log line and its faults is the file it read.

### Requirement: A hosted poller over a preset's interval

Lunamill SHALL behave as this line says: When a repository that does not follow its organization's preset sets `builds.trigger: own-server` over a preset with `builds.poll-minutes`, the poller it hosts polls from the lock `lunamill sync` writes.

#### Scenario: A hosted poller over a preset's interval

- **WHEN** a repository that does not follow its organization's preset sets `builds.trigger: own-server` over a preset with `builds.poll-minutes`
- **THEN** the poller it hosts polls from the lock `lunamill sync` writes.

### Requirement: The hosted poller serves one repository

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The hosted poller serves one repository

- **WHEN** the hosted poller starts with `LUNAMILL_SERVES=OWNER/NAME`
- **THEN** it serves that one repository as it serves the one `LUNAMILL_REPOSITORY` names today, and logs `ready-poller started for OWNER/NAME`.

### Requirement: Nothing to serve

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Nothing to serve

- **WHEN** it starts with no `LUNAMILL_SERVES`, or one of only spaces
- **THEN** it prints `ready-poller not started: LUNAMILL_SERVES is not set. Set it to an organization, such as acme, or to one repository, such as acme/billing.` and exits 1.

### Requirement: The old name of what a poller serves

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The old name of what a poller serves

- **WHEN** it starts with no `LUNAMILL_SERVES` and `LUNAMILL_REPOSITORY` set to VALUE
- **THEN** it prints `ready-poller not started: LUNAMILL_REPOSITORY is now LUNAMILL_SERVES. Set LUNAMILL_SERVES=VALUE in its place.` instead, and exits 1. With both set, it serves what `LUNAMILL_SERVES` names and says nothing of the other.

### Requirement: A name with no slash

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A name with no slash

- **WHEN** `LUNAMILL_SERVES` is a name with no `/`
- **THEN** the poller asks the code host for `users/NAME` at start, with `LUNAMILL_BOARD_TOKEN` when it is set and with no sign-in otherwise. For a personal account it prints `ready-poller not started: NAME is a personal account. Set LUNAMILL_SERVES to one repository of it, such as NAME/shop.` and exits 1. For a name the code host does not know it prints `ready-poller not started: NAME is not an account GitHub knows. Set LUNAMILL_SERVES to an organization, such as acme, or to one repository, such as acme/billing.` and exits 1. With no answer, or any other, the poller starts and asks again at each pass, and the first such answer is its reason not to poll, in the same words after `not polling: `.

### Requirement: What the hosted poller signs in with

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What the hosted poller signs in with

- **WHEN** `LUNAMILL_APP_CLIENT_ID` and `LUNAMILL_APP_PRIVATE_KEY` are both set to more than spaces
- **THEN** the poller signs in as that App: with a token of the App's installation on the owner `LUNAMILL_SERVES` names, for every repository of the installation, that carries read access to the organization's projects, contents, and pull requests, and write access to issues and Actions, and nothing else. Otherwise it signs in with `LUNAMILL_BOARD_TOKEN`.

### Requirement: The App's token is renewed

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The App's token is renewed

- **WHEN** a pass starts and the App's token has less than 10 minutes left, or there is none
- **THEN** the poller makes a new one first, so a poller that never restarts keeps polling past the hour.

### Requirement: Nothing to sign in with

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Nothing to sign in with

- **WHEN** neither the App's two variables nor `LUNAMILL_BOARD_TOKEN` is set
- **THEN** it logs `ready-poller started for` and its name, then its reason not to poll is `nothing to sign in with. Set LUNAMILL_APP_CLIENT_ID and LUNAMILL_APP_PRIVATE_KEY, or on a personal account LUNAMILL_BOARD_TOKEN`, which counts toward the slower retry as a missing token does today.

### Requirement: The App's key is refused

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The App's key is refused

- **WHEN** the code host answers 401 to the App's key
- **THEN** the reason not to poll is `GitHub refused the App's key`. Any other failure to make the token is logged `read failed (N in a row): REASON`, with the code host's own reason, and counts toward the slower retry.

### Requirement: No secret in the poller's log

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No secret in the poller's log

- **WHEN** the poller logs anything
- **THEN** the line holds neither the App's key nor any token.

### Requirement: A repository its organization's poller serves

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A repository its organization's poller serves

- **WHEN** a poller serves one repository that follows its organization's preset
- **THEN** by its lock on the default branch, it starts nothing, whatever the trigger, and its reason is `OWNER/NAME follows the preset in OWNER/lunamill-config, so the poller for OWNER starts its builds. To host that one, set LUNAMILL_SERVES=OWNER`. A repository that pins another owner's `lunamill-config` is polled as today. A repository follows its organization's preset when the first pin in its lock that holds a poller is `OWNER/lunamill-config`, OWNER being the repository's own owner, compared without regard to case.
