# telemetry-session-send Specification

## Purpose

How a session's events leave a machine: the session's record, the `SessionEnd` hook and `lunamill session-end`, the sweep of quiet sessions, and what marks an event taken.

## Requirements

### Requirement: The session's record

Lunamill SHALL behave as this line says: `lunamill session-start` makes a record of the session when it has none, with telemetry on or off: the session's ID, where its transcript is, the repository, and now as first seen. It leaves an existing record as it is, so a resumed or compacted session keeps its first seen. It prints what it prints today.

#### Scenario: The session's record

- **WHEN** `lunamill session-start` runs
- **THEN** `lunamill session-start` makes a record of the session when it has none, with telemetry on or off: the session's ID, where its transcript is, the repository, and now as first seen. It leaves an existing record as it is, so a resumed or compacted session keeps its first seen. It prints what it prints today.

### Requirement: A record from a command

Lunamill SHALL behave as this line says: A session with no record gets one from its first command of line 14 or 15, or from `lunamill session-end`, with that command's time as first seen.

#### Scenario: A record from a command

- **WHEN** a session has no record
- **THEN** A session with no record gets one from its first command of line 14 or 15, or from `lunamill session-end`, with that command's time as first seen.

### Requirement: The SessionEnd hook

Lunamill SHALL behave as this line says: `lunamill sync` writes a `SessionEnd` hook beside the hooks it writes today. The hook starts `lunamill session-end` for its session in the background and returns at once.

#### Scenario: The SessionEnd hook

- **WHEN** `lunamill sync` writes the hooks
- **THEN** `lunamill sync` writes a `SessionEnd` hook beside the hooks it writes today. The hook starts `lunamill session-end` for its session in the background and returns at once.

### Requirement: lunamill session-end

Lunamill SHALL behave as this line says: `lunamill session-end` closes the session's window as line 18 says and makes a send that includes each transcript's newest request. It prints nothing and exits 0, whatever happens. `lunamill --help` does not list it.

#### Scenario: lunamill session-end

- **WHEN** `lunamill session-end` runs
- **THEN** `lunamill session-end` closes the session's window as line 18 says and makes a send that includes each transcript's newest request. It prints nothing and exits 0, whatever happens. `lunamill --help` does not list it.

### Requirement: The sweep

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The sweep

- **WHEN** a command of line 14 or 15, or `lunamill session-end`, is about to send
- **THEN** Before a command of line 14 or 15, or `lunamill session-end`, makes its own send, it sweeps: for every other session with a record on the machine whose transcripts' newest entry is more than an hour old and less than 30 days old, it does what `lunamill session-end` does, but as the requirements on a reading of runs leave a session alone. It removes the record of a session whose transcripts are gone or older than 30 days.

### Requirement: A sweep that fails

Lunamill SHALL behave as this line says: A sweep that fails for one session goes on to the next, prints nothing, and does not change the command's output or exit code.

#### Scenario: A sweep that fails

- **WHEN** a sweep fails for one session
- **THEN** A sweep that fails for one session goes on to the next, prints nothing, and does not change the command's output or exit code.

### Requirement: Sent means taken

Lunamill SHALL behave as this line says: An event is marked taken in the record of the session whose transcripts it was read from, an event sent as a tied agent's session included, only when the app answered for its batch and did not list it as rejected. An event not marked is put in the queue again by every send while its transcript lasts, unless one with its `id` already waits there.

#### Scenario: Sent means taken

- **WHEN** the app answers for a batch
- **THEN** An event is marked taken in the record of the session whose transcripts it was read from, an event sent as a tied agent's session included, only when the app answered for its batch and did not list it as rejected. An event not marked is put in the queue again by every send while its transcript lasts, unless one with its `id` already waits there.

### Requirement: A transcript Lunamill cannot read

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A transcript Lunamill cannot read

- **WHEN** a session's transcripts hold `assistant` entries and no request Lunamill can read
- **THEN** A cost-note command posts its comment with no cost, prints `? No cost posted: this Lunamill can't read Claude Code VERSION's transcript. Update Lunamill, then run COMMAND.` on standard output before its own line, closes no window, sends nothing, and leaves the clock as it was. VERSION is the `version` the transcript's entries carry, and COMMAND is `lunamill ticket cost N`, or `lunamill pr cost P` for a pull request. Its exit code is what it would have been.

### Requirement: The readings that swept a session

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The readings that swept a session

- **WHEN** a sweep of a session, or its own `lunamill session-end`, finishes with everything taken
- **THEN** A session's record keeps each reading of runs that has swept it since its transcripts were last written; this one is added. A reading of runs is the version of a Lunamill run as a single file, and, for a Lunamill run from a checkout, a hash of the content of the module that reads a session's runs.

### Requirement: A session this reading has swept

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session this reading has swept

- **WHEN** a session's transcripts have not been written since it was last swept and this Lunamill's reading of runs is one its record keeps
- **THEN** the sweep leaves the session alone.

### Requirement: A session read again

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session read again

- **WHEN** a session the sweep reads by its age, quiet for more than an hour and less than 30 days, has not been written since it was last swept and this Lunamill's reading is not one its record keeps, a record that keeps none included
- **THEN** the sweep `lunamill session-end` makes does for that session what `lunamill session-end` does, again. Each run whose end this reading moves is sent a `run.ended` at its new end, and nothing already marked taken is sent again.

### Requirement: A command's own sweep leaves it

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A command's own sweep leaves it

- **WHEN** a command other than `lunamill session-end` sweeps before its own send
- **THEN** it leaves such a session for `lunamill session-end`'s sweep.
