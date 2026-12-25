# telemetry-session-send Specification

## Purpose

How a session's events leave a machine: the session's record, the `SessionEnd` hook and `lunamill session-end`, the sweep of quiet sessions, and what marks an event taken.

## Requirements

### Requirement: The session's record

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The session's record

- **WHEN** `lunamill session-start` runs for a session with no record
- **THEN** `lunamill session-start` makes a record of the session, with telemetry on or off: the session's ID, where its transcript is, the repository, and now as first seen. It prints what it prints today.

#### Scenario: A session that has a record

- **WHEN** `lunamill session-start` runs for a session that has a record
- **THEN** it changes nothing in it but `paused`, `sendsFrom`, and `keyedFrom`, as a command that touches it does, and fills in a transcript or a repository the record lacks, as today, so a resumed or compacted session keeps its first seen.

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
- **THEN** Before a command of line 14 or 15, or `lunamill session-end`, makes its own send, it sweeps: for every other session with a record on the machine whose transcripts' newest entry is more than an hour old and less than 30 days old, it does what `lunamill session-end` does, but as the requirements on a reading of runs leave a session alone, and passes over a session that was last written before the moment it sends from, is marked `paused`, or has no `keyedFrom` where the key has no sign-in moment. It removes the record of a session whose transcripts are gone or older than 30 days.

### Requirement: A sweep that fails

Lunamill SHALL behave as this line says: A sweep that fails for one session goes on to the next, prints nothing, and does not change the command's output or exit code.

#### Scenario: A sweep that fails

- **WHEN** a sweep fails for one session
- **THEN** A sweep that fails for one session goes on to the next, prints nothing, and does not change the command's output or exit code.

### Requirement: Sent means taken

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Sent means taken

- **WHEN** the app answers for a batch
- **THEN** An event is marked taken in the record of the session whose transcripts it was read from, an event sent as a tied agent's session included, only when the app answered for its batch and did not list it as rejected. An event not marked is put in the queue again by every send while its transcript lasts, its session may be sent, and it is dated at or after the moment the session sends from, unless one with its `id` already waits there. So one that `lunamill login` or `lunamill logout` dropped is not made again after the next sign-in.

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

### Requirement: What a paused session, a touch, and a sign-in moment are

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What a paused session, a touch, and a sign-in moment are

- **WHEN** the requirements of this capability say telemetry is paused, a command touches a session, or a key has a sign-in moment
- **THEN** Telemetry is paused when `DO_NOT_TRACK` or `LUNAMILL_TELEMETRY` turns it off in the environment, as `lunamill telemetry status` reads them. A command touches a session when it is that session's `lunamill session-start` or `lunamill session-end`, or a `lunamill ticket` or `lunamill pr` command it runs that starts its clock or closes its window. A key has a sign-in moment when it comes from the credentials file and a `signed-in` time stands beside it.

### Requirement: The moment a session sends from

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The moment a session sends from

- **WHEN** a session's events are sent, by its own command, by `lunamill session-end`, or by the sweep
- **THEN** only what is dated at or after the moment the session sends from is sent. That moment is the latest of its first seen, the key's sign-in moment or, for a key with none, its `keyedFrom`, and its `sendsFrom`.

### Requirement: What an earlier send missed

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What an earlier send missed

- **WHEN** a machine's key has a sign-in moment from before a session started, the machine is still signed in with it, and an earlier send missed some of the session's events
- **THEN** the next send sends them, as today.

### Requirement: A session last written before the moment

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session last written before the moment

- **WHEN** the sweep reaches a session whose transcripts were last written before the moment it sends from
- **THEN** it reads none of its transcripts and sends nothing for it.

### Requirement: A pause marks the session

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A pause marks the session

- **WHEN** a command touches a session while telemetry is paused
- **THEN** the session's record is marked `paused`, on a machine with a key or with none. Nothing of the session is sent and no transcript is read to send it, and the command does and prints everything else as today.

### Requirement: A paused session is never sent

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A paused session is never sent

- **WHEN** a session's record is marked `paused`
- **THEN** no send reads its transcripts or sends an event of it, whichever session's command makes the send, also once the variable is unset.

### Requirement: A session that comes out of a pause

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session that comes out of a pause

- **WHEN** a command touches a session marked `paused` while telemetry is not paused, on a machine with a key or with none
- **THEN** the mark is taken off and `sendsFrom` becomes that moment.

### Requirement: A key with no sign-in moment

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A key with no sign-in moment

- **WHEN** a command touches a session while telemetry is not paused and the key has no sign-in moment
- **THEN** a record without `keyedFrom` gets that moment as its `keyedFrom`. When it does with no key, or with a key that has a sign-in moment, `keyedFrom` is taken off. With a key that has none, no send reads the transcripts of, or sends an event of, a session whose record has no `keyedFrom`.

### Requirement: First seen and the cost stay

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: First seen and the cost stay

- **WHEN** a session is marked `paused`, or gains `sendsFrom` or `keyedFrom`
- **THEN** its first seen stays as it is, and so does the cost it posts on a ticket.

### Requirement: The record of a session passed over

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The record of a session passed over

- **WHEN** the sweep reaches a session it passes over, as last written before the moment it sends from, marked `paused`, or with no `keyedFrom` for a key that has no sign-in moment, whose transcripts are gone or older than 30 days
- **THEN** it removes its record, as for any other.
