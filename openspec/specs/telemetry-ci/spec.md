# telemetry-ci Specification

## Purpose

What Lunamill sends lunamill.ai about the CI runs on a pull request's commits: one event for each finished attempt of each workflow run, read from GitHub's record.

## Requirements

### Requirement: One event for each finished attempt

Lunamill SHALL behave as this line says: When the read of a pull request runs with telemetry on, it sends one `ci.run` for each finished attempt of each workflow run that a `pull_request` or a `push` event started on one of the pull request's commits. Its `pr` is the pull request, and its `at` is when the attempt finished. `data.commit` is the commit's full ID, `data.workflow` is GitHub's ID for the workflow, and `data.start` is when the attempt started.

#### Scenario: One event for each finished attempt

- **WHEN** the read of a pull request runs with telemetry on
- **THEN** it sends one `ci.run` for each finished attempt of each workflow run that a `pull_request` or a `push` event started on one of the pull request's commits. Its `pr` is the pull request, and its `at` is when the attempt finished. `data.commit` is the commit's full ID, `data.workflow` is GitHub's ID for the workflow, and `data.start` is when the attempt started.

### Requirement: A run's result

Lunamill SHALL behave as this line says: When a `ci.run` is sent, `data.result` is `passed` when GitHub's conclusion is `success` or `neutral`, `skipped` when it is `skipped`, `canceled` when it is `cancelled`, and `failed` for any other.

#### Scenario: A run's result

- **WHEN** a `ci.run` is sent
- **THEN** `data.result` is `passed` when GitHub's conclusion is `success` or `neutral`, `skipped` when it is `skipped`, `canceled` when it is `cancelled`, and `failed` for any other.

### Requirement: An unfinished attempt

Lunamill SHALL behave as this line says: When an attempt has not finished, it sends nothing.

#### Scenario: An unfinished attempt

- **WHEN** an attempt has not finished
- **THEN** it sends nothing.

### Requirement: A run that was run again

Lunamill SHALL behave as this line says: When a run was run again, it sends one `ci.run` for each of its attempts, each with its own start, finish, and result.

#### Scenario: A run that was run again

- **WHEN** a run was run again
- **THEN** it sends one `ci.run` for each of its attempts, each with its own start, finish, and result.

### Requirement: One ID for a CI attempt

Lunamill SHALL behave as this line says: When a `ci.run` is sent, its `id` is the same for the same repository, GitHub's ID for the run, and attempt, whoever sends it, and differs when any of the three differs. Its `ticket` and `stage` are null.

#### Scenario: One ID for a CI attempt

- **WHEN** a `ci.run` is sent
- **THEN** its `id` is the same for the same repository, GitHub's ID for the run, and attempt, whoever sends it, and differs when any of the three differs. Its `ticket` and `stage` are null.

### Requirement: The ci.run event

Lunamill SHALL behave as this line says: When `validateEvent` checks a `ci.run`, it accepts one with a `commit`, a `workflow`, a `start` that is a time, and a `result` of `passed`, `failed`, `canceled`, or `skipped`, and refuses any other.

#### Scenario: The ci.run event

- **WHEN** `validateEvent` checks a `ci.run`
- **THEN** it accepts one with a `commit`, a `workflow`, a `start` that is a time, and a `result` of `passed`, `failed`, `canceled`, or `skipped`, and refuses any other.

### Requirement: No ci.result

Lunamill SHALL behave as this line says: When any command or job sends telemetry, nothing sends `ci.result`. The schema keeps the type, so an older Lunamill's events are still taken.

#### Scenario: No ci.result

- **WHEN** any command or job sends telemetry
- **THEN** nothing sends `ci.result`. The schema keeps the type, so an older Lunamill's events are still taken.

### Requirement: A run on a commit a force push replaced

Lunamill SHALL behave as this line says: When a `pull_request` or a `push` event started a workflow run on the pull request's branch, at or after the pull request opened and no later than its last close or merge, and the run's commit is no longer one of the pull request's commits, the read of that pull request sends one `ci.run` for each finished attempt of the run, as it does for a run on one of its commits: `pr` is the pull request, and `data.commit` is the commit the run ran on.

#### Scenario: A run on a commit a force push replaced

- **WHEN** a `pull_request` or a `push` event started a workflow run on the pull request's branch, at or after the pull request opened and no later than its last close or merge, and the run's commit is no longer one of the pull request's commits
- **THEN** the read of that pull request sends one `ci.run` for each finished attempt of the run, as it does for a run on one of its commits: `pr` is the pull request, and `data.commit` is the commit the run ran on.

### Requirement: A run from before or after the pull request was open

Lunamill SHALL behave as this line says: When a run on a branch of that name started before the pull request opened, or after it last closed or merged, and its commit is not one of the pull request's commits, the read sends nothing for it.

#### Scenario: A run from before or after the pull request was open

- **WHEN** a run on a branch of that name started before the pull request opened, or after it last closed or merged, and its commit is not one of the pull request's commits
- **THEN** the read sends nothing for it.

### Requirement: A branch of the same name in another repository

Lunamill SHALL behave as this line says: When a run's branch has the name of the pull request's branch and is in another repository, as a push to the default branch is for a pull request opened from a fork's default branch, and its commit is not one of the pull request's commits, the read sends nothing for it.

#### Scenario: A branch of the same name in another repository

- **WHEN** a run's branch has the name of the pull request's branch and is in another repository, as a push to the default branch is for a pull request opened from a fork's default branch, and its commit is not one of the pull request's commits
- **THEN** the read sends nothing for it.

### Requirement: A run two pull requests could take

Lunamill SHALL behave as this line says: When a run ran on one pull request's branch while that pull request was open, and its commit is also one of another pull request's commits, the read sends it once, for the pull request whose branch it ran on.

#### Scenario: A run two pull requests could take

- **WHEN** a run ran on one pull request's branch while that pull request was open, and its commit is also one of another pull request's commits
- **THEN** the read sends it once, for the pull request whose branch it ran on.
