# telemetry-report Specification

## Purpose

`lunamill telemetry report`: what it reads from GitHub and the board, what it sends, what it prints, and the job in `run-tickets.yml` that runs it.

## Requirements

### Requirement: One pull request's report

Lunamill SHALL behave as this line says: When `lunamill telemetry report --pr N` runs with telemetry on, it sends the ticket states and the moves to Ready as `telemetry-ticket-state` says, and the events of the read of pull request N.

#### Scenario: One pull request's report

- **WHEN** `lunamill telemetry report --pr N` runs with telemetry on
- **THEN** it sends the ticket states and the moves to Ready as `telemetry-ticket-state` says, and the events of the read of pull request N.

### Requirement: Every recent pull request's report

Lunamill SHALL behave as this line says: When `lunamill telemetry report` runs with no pull request named, it sends the same for every pull request the repository shows updated in the last 14 days. With `--days D` it is the last D days.

#### Scenario: Every recent pull request's report

- **WHEN** `lunamill telemetry report` runs with no pull request named
- **THEN** it sends the same for every pull request the repository shows updated in the last 14 days. With `--days D` it is the last D days.

### Requirement: What a send prints

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What a send prints

- **WHEN** the app accepts the request
- **THEN** it prints `Sent N events: A ticket states, B moves to Ready, C pull request states, and D CI runs. E were new to app.lunamill.ai.` and exits 0. N is every event sent, and E is how many the app says it did not already have. A kind with none, or whose read failed, is left out of the list: two kinds read `A ticket states and D CI runs`, and one kind reads alone. A count of one is written in the singular, as `Sent 1 event: 1 move to Ready. 1 was new to app.lunamill.ai.`, `1 ticket state`, `1 pull request state`, and `1 CI run`. With none new, the line ends `0 were new to app.lunamill.ai.`

### Requirement: Events the app rejects

Lunamill SHALL behave as this line says: When the app lists some as rejected, the line ends ` It rejected M.`

#### Scenario: Events the app rejects

- **WHEN** the app lists some as rejected
- **THEN** the line ends ` It rejected M.`

### Requirement: Nothing to send

Lunamill SHALL behave as this line says: When there is nothing to send, it prints `No events to send.` and exits 0.

#### Scenario: Nothing to send

- **WHEN** there is nothing to send
- **THEN** it prints `No events to send.` and exits 0.

### Requirement: A read that fails

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A read that fails

- **WHEN** a read fails
- **THEN** it prints `✗ Could not read WHAT: REASON.` before the line it prints when the app accepts the request, sends what the other reads gave, and exits 1. WHAT is `the ticket states`, `the board's moves`, `the pull requests`, or `the CI runs`. Each is printed once at most, with the first reason. When the list of pull requests, or pull request N of `--pr N`, cannot be read, WHAT is `the pull requests`, no CI run is read, and there is no line about the CI runs.

### Requirement: An app that cannot be reached

Lunamill SHALL behave as this line says: When the app cannot be reached or refuses the request, it prints `✗ REASON. Sent N events before it.` and exits 1. It keeps none for a later run, and neither sends nor removes any other event waiting to be sent from the machine.

#### Scenario: An app that cannot be reached

- **WHEN** the app cannot be reached or refuses the request
- **THEN** it prints `✗ REASON. Sent N events before it.` and exits 1. It keeps none for a later run, and neither sends nor removes any other event waiting to be sent from the machine.

### Requirement: Nothing read with telemetry off

Lunamill SHALL behave as this line says: When telemetry is off or there is no key, it reads nothing, sends nothing, prints `Telemetry is off: sent nothing.`, and exits 0.

#### Scenario: Nothing read with telemetry off

- **WHEN** telemetry is off or there is no key
- **THEN** it reads nothing, sends nothing, prints `Telemetry is off: sent nothing.`, and exits 0.

### Requirement: The command is hidden

Lunamill SHALL behave as this line says: `lunamill --help` and the docs do not show `lunamill telemetry report`. `lunamill telemetry`'s usage line reads `Usage: lunamill telemetry status|show|flush|report`.

#### Scenario: The command is hidden

- **WHEN** a person reads `lunamill --help` or the docs
- **THEN** neither shows `lunamill telemetry report`, and `lunamill telemetry`'s usage line reads `Usage: lunamill telemetry status|show|flush|report`.

### Requirement: The Report job

Lunamill SHALL behave as this line says: A job named "Report" in `run-tickets.yml` runs `lunamill telemetry report --pr N` when pull request N, from the repository itself and not Dependabot's, is opened, reopened, marked ready, made a draft, or closed. It runs `lunamill telemetry report` at the 07:00 UTC run and when the board sync is started by hand. It runs after "Sync the board" when that runs, and whether or not the repository has the board part on.

#### Scenario: The Report job

- **WHEN** pull request N, from the repository itself and not Dependabot's, is opened, reopened, marked ready, made a draft, or closed; the 07:00 UTC run starts; or the board sync is started by hand
- **THEN** a job named "Report" in `run-tickets.yml` runs `lunamill telemetry report --pr N` for the pull request's event, and `lunamill telemetry report` for the other two. It runs after "Sync the board" when that runs, and whether or not the repository has the board part on.

### Requirement: The Report job's access

Lunamill SHALL behave as this line says: The job may read the repository's contents, issues, pull requests, and workflow runs, and nothing else. Its checkout is of the default branch, whatever started the run. In `run.yml`, the `tickets` job, which calls `run-tickets.yml`, grants `actions: read` besides what it grants today, since a called workflow's job gets no more than its caller grants.

#### Scenario: The Report job's access

- **WHEN** the Report job runs
- **THEN** it may read the repository's contents, issues, pull requests, and workflow runs, and nothing else. Its checkout is of the default branch, whatever started the run. In `run.yml`, the `tickets` job, which calls `run-tickets.yml`, grants `actions: read` besides what it grants today, since a called workflow's job gets no more than its caller grants.

### Requirement: No new trigger in a repository's file

Lunamill SHALL behave as this line says: `src/workflow-files.mts` and the file a repository gets, `lunamill.yml`, gain no trigger and no schedule.

#### Scenario: No new trigger in a repository's file

- **WHEN** `lunamill sync` writes a repository's `lunamill.yml`
- **THEN** `src/workflow-files.mts` and the file it writes gain no trigger and no schedule.

### Requirement: Kept cloud runs sent by the report

Lunamill SHALL behave as this line says: `lunamill telemetry report` with no `--pr`, in GitHub Actions, also sends the events of every file line 60 kept on a run of the last 14 days, or of the last D days with `--days D`. Its line gains `K kept from R cloud runs` as the last kind in its list, written `1 kept from 1 cloud run` for one.

#### Scenario: Kept cloud runs sent by the report

- **WHEN** `lunamill telemetry report` runs with no `--pr`, in GitHub Actions
- **THEN** `lunamill telemetry report` with no `--pr`, in GitHub Actions, also sends the events of every file line 60 kept on a run of the last 14 days, or of the last D days with `--days D`. Its line gains `K kept from R cloud runs` as the last kind in its list, written `1 kept from 1 cloud run` for one.

### Requirement: Kept cloud runs that cannot be read

Lunamill SHALL behave as this line says: When those files cannot be read, it prints `✗ Could not read the kept cloud runs: REASON.` and goes on as the report's other failed reads do. With `--pr N`, and outside GitHub Actions, it reads none and prints no line about them.

#### Scenario: Kept cloud runs that cannot be read

- **WHEN** those files cannot be read
- **THEN** It prints `✗ Could not read the kept cloud runs: REASON.` and goes on as the report's other failed reads do. With `--pr N`, and outside GitHub Actions, it reads none and prints no line about them.

### Requirement: A report where telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A report where telemetry is off

- **WHEN** `lunamill telemetry report` runs in a checkout whose telemetry is off, by hand or in the Report job, with a key and with or without `--pr` or `--days`
- **THEN** it reads nothing from the ticket system, the board, or the code host, sends nothing, the events cloud runs kept included, prints `Telemetry is off: sent nothing.`, and exits 0.
