## ADDED Requirements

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
