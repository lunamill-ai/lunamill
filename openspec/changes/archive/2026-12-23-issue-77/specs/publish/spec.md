## ADDED Requirements

### Requirement: A session's commits made again by the App

Lunamill SHALL behave as this line says: When Publish has the App's key and its client ID and the commits pass its checks, each commit the session handed over is made again by the App through GitHub's API: with the same files, its parents the new commits of those it had, a merge's other parent still the default branch's commit, and no author or committer in the request, which is what has GitHub sign it.

#### Scenario: A session's commits made again by the App

- **WHEN** Publish has the App's key and its client ID and the commits pass its checks
- **THEN** each commit the session handed over is made again by the App through GitHub's API: with the same files, its parents the new commits of those it had, a merge's other parent still the default branch's commit, and no author or committer in the request, which is what has GitHub sign it.

### Requirement: The message of a commit made again

Lunamill SHALL behave as this line says: When Publish makes a commit again, its message is the session's own, ending with the line `Co-authored-by: Claude <noreply@anthropic.com>`, which is there once when the session wrote it too.

#### Scenario: The message of a commit made again

- **WHEN** Publish makes a commit again
- **THEN** its message is the session's own, ending with the line `Co-authored-by: Claude <noreply@anthropic.com>`, which is there once when the session wrote it too.

### Requirement: Commits already there

Lunamill SHALL behave as this line says: When the session handed over a commit that is already on the pull request, or on the default branch, Publish leaves it as it is, with its own ID.

#### Scenario: Commits already there

- **WHEN** the session handed over a commit that is already on the pull request, or on the default branch
- **THEN** Publish leaves it as it is, with its own ID.

### Requirement: The branch of commits made again

Lunamill SHALL behave as this line says: When every commit is made, a build's branch is made at the newest one, and any other run's branch is moved to it, forward only. The log says `Pushed N commits to BRANCH.`, as today.

#### Scenario: The branch of commits made again

- **WHEN** every commit is made
- **THEN** a build's branch is made at the newest one, and any other run's branch is moved to it, forward only. The log says `Pushed N commits to BRANCH.`, as today.

### Requirement: The commit Publish waits on

Lunamill SHALL behave as this line says: When Publish waits for CI, and when it checks that a pull request has no newer commit before marking it ready, it goes by the newest commit it made, not the session's.

#### Scenario: The commit Publish waits on

- **WHEN** Publish waits for CI, and when it checks that a pull request has no newer commit before marking it ready
- **THEN** it goes by the newest commit it made, not the session's.

### Requirement: Commit IDs in what a session wrote

Lunamill SHALL behave as this line says: When a commit's message, or the title, body, comment, reply, ticket, or follow-up a session asked for, names one of the session's commits by its whole ID or its first 7 characters or more, Publish writes the new commit's ID there, cut to the same length. Any other ID stays as written.

#### Scenario: Commit IDs in what a session wrote

- **WHEN** a commit's message, or the title, body, comment, reply, ticket, or follow-up a session asked for, names one of the session's commits by its whole ID or its first 7 characters or more
- **THEN** Publish writes the new commit's ID there, cut to the same length. Any other ID stays as written.

### Requirement: A call GitHub does not answer

Lunamill SHALL behave as this line says: When GitHub gives no answer, or an error from 500 up, while Publish makes the commits or moves the branch, it tries that call again up to three more times, 15 seconds apart.

#### Scenario: A call GitHub does not answer

- **WHEN** GitHub gives no answer, or an error from 500 up, while Publish makes the commits or moves the branch
- **THEN** it tries that call again up to three more times, 15 seconds apart.

### Requirement: Commits GitHub does not take

Lunamill SHALL behave as this line says: When it still fails, or GitHub refuses for another reason, such as a branch that has moved on, the branch is not touched and nothing is pushed unsigned. The run says `Not pushed: the code host refused it: REASON.` and does what it does today for a refused push. REASON is worded as an update's is, such as `GitHub answered 502 Bad Gateway`.

#### Scenario: Commits GitHub does not take

- **WHEN** it still fails, or GitHub refuses for another reason, such as a branch that has moved on
- **THEN** the branch is not touched and nothing is pushed unsigned. The run says `Not pushed: the code host refused it: REASON.` and does what it does today for a refused push. REASON is worded as an update's is, such as `GitHub answered 502 Bad Gateway`.

### Requirement: A refused bundle under the App

Lunamill SHALL behave as this line says: When a check of Publish's refuses the session's commits, nothing of them is sent to GitHub, and the reason names the session's own commit ID, which is the one in the run's file.

#### Scenario: A refused bundle under the App

- **WHEN** a check of Publish's refuses the session's commits
- **THEN** nothing of them is sent to GitHub, and the reason names the session's own commit ID, which is the one in the run's file.

### Requirement: Commits with no App

Lunamill SHALL behave as this line says: When the App's key or its client ID does not reach Publish, it pushes the session's commits with git, unsigned, with their own messages and IDs, as today.

#### Scenario: Commits with no App

- **WHEN** the App's key or its client ID does not reach Publish
- **THEN** it pushes the session's commits with git, unsigned, with their own messages and IDs, as today.

## MODIFIED Requirements

### Requirement: What it pushes

Lunamill SHALL behave as this line says: When Publish pushes, this run's branch is the only branch or tag it makes or moves, forward only, and never the default branch. Under the App it first pushes the session's newest commit to one temporary ref under `refs/lunamill/`, which is no branch or tag, and removes it whether or not the commits could be made. A ref it could not remove is named in the log, and does not fail the run.

#### Scenario: What it pushes

- **WHEN** Publish pushes
- **THEN** this run's branch is the only branch or tag it makes or moves, forward only, and never the default branch. Under the App it first pushes the session's newest commit to one temporary ref under `refs/lunamill/`, which is no branch or tag, and removes it whether or not the commits could be made. A ref it could not remove is named in the log, and does not fail the run.
