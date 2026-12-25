## ADDED Requirements

### Requirement: What a session's repository, and a session found, are

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What a session's repository, and a session found, are

- **WHEN** the requirements of this capability name a session's repository, or say a session is found
- **THEN** A session's repository is the one whose main checkout the session's record on the machine names, from when Lunamill first saw the session. Its config is read at the root of the checkout the session's own command or hook runs in when that checkout is the repository's main checkout or a worktree of it, and at the main checkout otherwise, with `LUNAMILL_LOCK` and `LUNAMILL_CONFIG` left out. A session is found by its own `lunamill session-start` and `lunamill session-end`, by a `lunamill ticket` or `lunamill pr` command it runs that closes its window, and by another session's sweep that would otherwise send for it. The first three are the session's own, and find it on a machine with a key or with none. A command that only starts the session's clock does not find it. A repository's telemetry is off, and its config can't be read, as `telemetry-setting` says.

### Requirement: A session's own send where its repository is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session's own send where its repository is off

- **WHEN** a `lunamill ticket` or `lunamill pr` command that closes its session's window, or `lunamill session-end`, makes its session's send and the telemetry of the session's repository is off
- **THEN** it reads none of that session's transcripts and sends none of its events: no `session.request`, `session.working`, `session.work`, `run.started`, or `run.ended`. This holds whatever the config of the checkout the command runs in, when that is another repository's: such a checkout's config decides the command's own events ("A command's own events where telemetry is off" in `telemetry-setting`) and the windows it closes ("A window of a repository that is off" and "A clock notes its pull request's repository is off" in `telemetry-windows`), and sets no mark on the session's record.

### Requirement: A sweep passes over a repository that is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A sweep passes over a repository that is off

- **WHEN** a command or `lunamill session-end`, run in any repository, sweeps the machine's other sessions before its own send
- **THEN** it reads no transcript of, and sends no event for, a session whose repository's telemetry is off. It sends for the others as today, also when it runs in a checkout whose own telemetry is off.

### Requirement: A session found off is marked

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session found off is marked

- **WHEN** a session is found with its repository's telemetry off
- **THEN** its record is marked `off`.

### Requirement: A session marked off is never sent

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session marked off is never sent

- **WHEN** a session's record is marked `off`
- **THEN** no send reads its transcripts or sends an event of it, whichever session's command makes the send, also once its repository's telemetry is on again. Its record is removed as any other once its transcripts are gone or older than 30 days.

### Requirement: A session found on again

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session found on again

- **WHEN** one of the session's own finds a session marked `off` with its repository's telemetry on
- **THEN** the mark is taken off and `sendsFrom` becomes that moment, so the session sends only what is dated at or after it. A sweep takes no mark off. The session's first seen stays, and so does the cost it posts on a ticket.

### Requirement: A session whose config can't be read

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session whose config can't be read

- **WHEN** the config of a session's repository can't be read
- **THEN** a send or a sweep passes that session over as "A session's own send where its repository is off" and "A sweep passes over a repository that is off" say, and whoever finds it neither marks its record nor takes a mark off. Once the lock reads again with telemetry on, a session that is not marked sends its requests, working time, and runs from the moment it sends from, as if it had not been passed over. A window a command closed meanwhile is not sent.

### Requirement: A session whose repository is gone

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session whose repository is gone

- **WHEN** a session's record names a main checkout that is gone, or one that holds no `.lunamill/config.yaml`
- **THEN** the session is found as one whose repository's telemetry is on with `detail: skills`, and is sent as today.

### Requirement: A session found with detail stages

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session found with detail stages

- **WHEN** a session is found with `telemetry.detail: stages` in its repository's config and telemetry on
- **THEN** its record is marked `stages`. While it is marked, every send of it, a sweep's included, sends no `run.started` or `run.ended` and sends each `session.request` with `data.agent` null, whatever the config says by then.

### Requirement: A session found with detail skills again

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session found with detail skills again

- **WHEN** one of the session's own finds a session marked `stages` with telemetry on and `detail: skills`
- **THEN** the mark is taken off and `namesFrom` becomes that moment: the session sends no `run.started` or `run.ended` for a run that started before it, and a `session.request` made before it is sent with `data.agent` null. A sweep takes no mark off.

## MODIFIED Requirements

### Requirement: The session's record

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The session's record

- **WHEN** `lunamill session-start` runs for a session with no record
- **THEN** `lunamill session-start` makes a record of the session, with telemetry on or off: the session's ID, where its transcript is, the repository, and now as first seen. It prints what it prints today.

#### Scenario: A session that has a record

- **WHEN** `lunamill session-start` runs for a session that has a record
- **THEN** it changes nothing in it but `paused`, `sendsFrom`, `keyedFrom`, `off`, `stages`, and `namesFrom`, and fills in a transcript or a repository the record lacks, as today. So a resumed or compacted session keeps its first seen.

### Requirement: The sweep

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The sweep

- **WHEN** a command of line 14 or 15, or `lunamill session-end`, is about to send
- **THEN** Before a command of line 14 or 15, or `lunamill session-end`, makes its own send, it sweeps: for every other session with a record on the machine whose transcripts' newest entry is more than an hour old and less than 30 days old, it does what `lunamill session-end` does, but as the requirements on a reading of runs leave a session alone, and passes over a session that was last written before the moment it sends from, is marked `paused` or `off`, has no `keyedFrom` where the key has no sign-in moment, or whose repository's telemetry is off or config can't be read. It removes the record of a session whose transcripts are gone or older than 30 days.

### Requirement: The record of a session passed over

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The record of a session passed over

- **WHEN** the sweep reaches a session it passes over, as last written before the moment it sends from, marked `paused` or `off`, with no `keyedFrom` for a key that has no sign-in moment, or of a repository whose telemetry is off or config can't be read, whose transcripts are gone or older than 30 days
- **THEN** it removes its record, as for any other.
