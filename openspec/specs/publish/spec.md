# publish Specification

## Purpose

What the last job of a run in the cloud checks, refuses, and does on the code host for the session.

## Requirements

### Requirement: Running nothing

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Running nothing

- **WHEN** Publish reads what a session left
- **THEN** `lunamill session publish` never checks out or runs anything from the bundle, and reads git with hooks and the machine's git settings off.

### Requirement: A bundle it refuses

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A bundle it refuses

- **WHEN** Publish checks a bundle
- **THEN** It refuses a bundle that is not one branch, does not start from the commit Prepare handed over, or adds a commit with a symbolic link, a submodule, a change under `.github/workflows/`, or a merge of anything but the default branch; and one whose `.github/workflows/` differs from its merge base with the default branch. Nor does it push a commit in another's name, or whose message links another ticket in a wording the code host documents; a build that asks for no pull request, one it may not open, or one that links another ticket; or commits for a pull request that is closed or has moved on. Nothing the session asked for is done then but a stop and an end, and a conflict's is marked as stopped. It prints and comments the "Not pushed" lines, each as one short line with no marker of the session's.

### Requirement: What it pushes

Lunamill SHALL behave as this line says: When Publish pushes, this run's branch is the only branch or tag it makes or moves, forward only, and never the default branch. Under the App it first pushes the session's newest commit to one temporary ref under `refs/lunamill/`, which is no branch or tag, and removes it whether or not the commits could be made. A ref it could not remove is named in the log, and does not fail the run.

#### Scenario: What it pushes

- **WHEN** Publish pushes
- **THEN** this run's branch is the only branch or tag it makes or moves, forward only, and never the default branch. Under the App it first pushes the session's newest commit to one temporary ref under `refs/lunamill/`, which is no branch or tag, and removes it whether or not the commits could be made. A ref it could not remove is named in the log, and does not fail the run.

### Requirement: The pull request it opens

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The pull request it opens

- **WHEN** a build asked for a pull request
- **THEN** It opens at most one pull request: a draft, into the default branch, that closes only this run's ticket, with the title cut to 200 characters and the body to 20,000. It records the run's ticket on it.

### Requirement: Marking ready

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Marking ready

- **WHEN** CI has finished on what Publish pushed
- **THEN** It marks a pull request a build opened ready only when every check finished on its newest commit and none failed. One opened with `lunamill pr open --draft` stays a draft for its owner to mark ready. When no check has started after ten minutes, or CI has not finished after an hour, it says so there. It asks the code host what a build's pull request would close once it is opened and again before it is marked ready, and where that is another ticket it says so and does nothing more with it.

### Requirement: What it may be asked

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What it may be asked

- **WHEN** a session asked for writes
- **THEN** It replies to and resolves only threads of this run's pull request, and comments on, edits, stops, or ends only this run's ticket and pull request. It also lists a follow-up in the pull request this run opened or answers, as `lunamill follow-up` does, every box unticked, and refuses one from a build that opened none, or from any other run, naming it in the run's log. It opens a ticket from a Conflict or a Dependency run, and asks for the review again. When what the session left did not arrive, when a build left nothing, or when the session did not finish and left no commits, it says so there, with the run's address.

### Requirement: Markers

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Markers

- **WHEN** Publish posts what a session wrote
- **THEN** Everything it posts carries the agent's mark, and any other marker of Lunamill's in it is removed, except the one the request itself is for.

### Requirement: What it never does

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What it never does

- **WHEN** a session asks for something else
- **THEN** It merges, approves, tags, releases, and starts nothing on request. A request it does not know is refused and named in the run's log.

### Requirement: Its token

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Its token

- **WHEN** Publish waits for CI
- **THEN** It makes its token again every 45 minutes while it waits for CI, and a read that fails is made again.

### Requirement: A run's usage sent from Publish

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A run's usage sent from Publish

- **WHEN** `LUNAMILL_TELEMETRY_TOKEN` is set and a build, answer, conflict, dependency, or review run's Publish sends the run's events
- **THEN** It sends one `session.request` for each request the Session job read from the session's transcripts (lines 1 to 4, for the whole session), the `session.working` of line 11, one `session.work` from when the Session job started the agent to when it ended, with the run's kind as its stage, its pull request when it has one, and otherwise its ticket, and the run's `run.started` and `run.ended` events. `stage.ended`, and `pr.ticket` when the run opened a pull request, are sent as today.

### Requirement: Publish with no telemetry key

Lunamill SHALL behave as this line says: When `LUNAMILL_TELEMETRY_TOKEN` is not set, or empty, a run's Publish, a review's included, sends nothing, writes no queue, and prints nothing it does not print today.

#### Scenario: Publish with no telemetry key

- **WHEN** `LUNAMILL_TELEMETRY_TOKEN` is not set, or empty
- **THEN** a run's Publish, a review's included, sends nothing, writes no queue, and prints nothing it does not print today.

### Requirement: A review's failed send

Lunamill SHALL behave as this line says: When a review run's send fails, Publish prints `Usage not sent: REASON.`, as a build's does, and the run's result is what it would have been.

#### Scenario: A review's failed send

- **WHEN** a review run's send fails
- **THEN** Publish prints `Usage not sent: REASON.`, as a build's does, and the run's result is what it would have been.

### Requirement: The session's asked commands record nothing

Lunamill SHALL behave as this line says: When Publish runs the `lunamill pr` and `lunamill ticket` commands a session asked for, with `LUNAMILL_TELEMETRY_TOKEN` set, they record no event. A build that opens a pull request sends the states Publish's read of it finds.

#### Scenario: The session's asked commands record nothing

- **WHEN** Publish runs the `lunamill pr` and `lunamill ticket` commands a session asked for, with `LUNAMILL_TELEMETRY_TOKEN` set
- **THEN** they record no event. A build that opens a pull request sends the states Publish's read of it finds.

### Requirement: A run's events with a pull request name no ticket

Lunamill SHALL behave as this line says: When the run has a pull request, every event in "A run's usage sent from Publish" other than `pr.ticket` names no ticket; a run with none names its ticket, as today.

#### Scenario: A run's events with a pull request name no ticket

- **WHEN** the run has a pull request
- **THEN** every event in "A run's usage sent from Publish" other than `pr.ticket` names no ticket; a run with none names its ticket, as today.

### Requirement: A session's --ticket on pr open

Lunamill SHALL behave as this line says: When a build session asks for `lunamill pr open` with `--ticket KEY`, Publish accepts it, ignores KEY, and opens the pull request without the flag: the run's ticket is the one stated, so a session cannot state another. The `pr open` Publish runs records no event, as "The session's asked commands record nothing" already says, so the run sends one statement.

#### Scenario: A session's --ticket on pr open

- **WHEN** a build session asks for `lunamill pr open` with `--ticket KEY`
- **THEN** Publish accepts it, ignores KEY, and opens the pull request without the flag, and the run sends one statement, naming the run's ticket.

### Requirement: A session cannot state a pull request's ticket

Lunamill SHALL behave as this line says: When a cloud session asks for `lunamill pr ticket`, Publish refuses it as "a session can't ask for this", like any command not in "What it may be asked".

#### Scenario: A session cannot state a pull request's ticket

- **WHEN** a cloud session asks for `lunamill pr ticket`
- **THEN** Publish refuses it as "a session can't ask for this", like any command not in "What it may be asked".

### Requirement: Publish reads its pull request

Lunamill SHALL behave as this line says: When `LUNAMILL_TELEMETRY_TOKEN` is set and a build, answer, conflict, or dependency run's Publish has a pull request, the one it opened or the one the run was for, it runs the read of that pull request once, after it has waited for CI on the pushed commit or had no commit to wait for, and sends the read's events in a send of their own. It builds no `pr.state` from its own clock. A run with no pull request, and a review run, run no read.

#### Scenario: Publish reads its pull request

- **WHEN** `LUNAMILL_TELEMETRY_TOKEN` is set and a build, answer, conflict, or dependency run's Publish has a pull request, the one it opened or the one the run was for
- **THEN** it runs the read of that pull request once, after it has waited for CI on the pushed commit or had no commit to wait for, and sends the read's events in a send of their own. It builds no `pr.state` from its own clock. A run with no pull request, and a review run, run no read.

### Requirement: Publish's read that fails

Lunamill SHALL behave as this line says: When Publish's read of its pull request, or its send, fails, Publish prints `Pull request history not sent: REASON.`, and the run's result is what it would have been.

#### Scenario: Publish's read that fails

- **WHEN** Publish's read of its pull request, or its send, fails
- **THEN** Publish prints `Pull request history not sent: REASON.`, and the run's result is what it would have been.

### Requirement: The pull request's ticket from Publish

Lunamill SHALL behave as this line says: When the run opened a pull request, Publish still sends one `pr.ticket` naming the run's ticket, with the run's usage, as before.

#### Scenario: The pull request's ticket from Publish

- **WHEN** the run opened a pull request
- **THEN** Publish still sends one `pr.ticket` naming the run's ticket, with the run's usage, as before.

### Requirement: Transcripts that could not be read

Lunamill SHALL behave as this line says: When the Session job read no request from the transcripts, Publish sends one `session.usage` for each model from Claude Code's own totals for the run, as today, sends no `session.request`, and prints `? This run's transcripts could not be read: its usage is sent as one total for each model.`

#### Scenario: Transcripts that could not be read

- **WHEN** the Session job read no request from the transcripts
- **THEN** Publish sends one `session.usage` for each model from Claude Code's own totals for the run, as today, sends no `session.request`, and prints `? This run's transcripts could not be read: its usage is sent as one total for each model.`

### Requirement: Transcripts that differ from Claude Code's totals

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Transcripts that differ from Claude Code's totals

- **WHEN** the transcripts' token counts, added up, differ from Claude Code's own totals for the run
- **THEN** Publish prints `? This run's transcripts and Claude Code's own totals differ: A tokens against B. Its usage on app.lunamill.ai may be wrong.`, and sends the usage as the transcripts have it. A is every token of the transcripts' requests, in, out, read from the cache, and written to it, and B is the same four counts of Claude Code's totals, over every model.

### Requirement: A failed send is kept

Lunamill SHALL behave as this line says: When Publish's send fails, it prints `Usage not sent: REASON.` as today, and the run keeps the events, exactly as Publish made them, as a file on the run for 14 days.

#### Scenario: A failed send is kept

- **WHEN** Publish's send fails
- **THEN** It prints `Usage not sent: REASON.` as today, and the run keeps the events, exactly as Publish made them, as a file on the run for 14 days.

### Requirement: Publish adds corrections

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Publish adds corrections

- **WHEN** Publish carries out what a session asked for
- **THEN** it also adds corrections, from a build or an answer, to this run's ticket or pull request alone. It adds them also when it refuses the run's commits.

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
