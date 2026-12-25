# telemetry-windows Specification

## Purpose

The `session.work` event: the session's clock, the window each command and a session's end closes, and what the window names.

## Requirements

### Requirement: What a clock holds

Lunamill SHALL behave as this line says: A session's clock holds a ticket or none, a pull request or none, a stage or none, its start, and where its next cost note measures from, which is its start until a session's end or a sweep restarts it.

#### Scenario: What a clock holds

- **WHEN** a session's clock is written
- **THEN** A session's clock holds a ticket or none, a pull request or none, a stage or none, its start, and where its next cost note measures from, which is its start until a session's end or a sweep restarts it.

### Requirement: A clock started

Lunamill SHALL behave as this line says: When `lunamill ticket claim N` or `lunamill ticket refining N` runs in a session with no clock, the clock starts at first seen, with ticket N and stage `build` for `claim` or `refine` for `refining`. No window is closed.

#### Scenario: A clock started

- **WHEN** `lunamill ticket claim N` or `lunamill ticket refining N` runs in a session with no clock
- **THEN** The clock starts at first seen, with ticket N and stage `build` for `claim` or `refine` for `refining`. No window is closed.

### Requirement: A cost note closes a window

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A cost note closes a window

- **WHEN** a cost-note command runs
- **THEN** A cost-note command closes the window from the clock's start, or from first seen with no clock, to now, and restarts the clock at now. `lunamill ticket refined N` and `waiting N` name ticket N and stage `refine`. `stop N` names ticket N and stage `build`. `lunamill ticket cost N` names ticket N and the stage the clock held, or none. `lunamill pr cost P` names pull request P and stage `build`, or `answer` with `--stage answer`. The clock keeps what the command named: a `lunamill ticket` command leaves it with no pull request, and `lunamill pr cost` leaves its ticket as it was. The cost note itself is measured from where the clock says its next cost note measures from, or as it is today with no clock, and the next one measures from now.

### Requirement: One event for each window

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: One event for each window

- **WHEN** a window is closed with telemetry on
- **THEN** With telemetry on, each closed window sends one `session.work`. Its `data.start` is the window's start, or the moment the session sends from when that is later, its `at` is the window's end, and its `ticket`, `pr`, and `stage` are the window's. A window with a pull request names no ticket. A window that ends at or before its start, or at or before that moment, sends nothing. A tied agent's window follows its session's moment. "A window of a repository that is off" and "A clock notes its pull request's repository is off" say which windows send none.

### Requirement: One ID for a window

Lunamill SHALL behave as this line says: A `session.work`'s `id` is the same for the same session and start, and differs when either differs.

#### Scenario: One ID for a window

- **WHEN** a `session.work` is made
- **THEN** A `session.work`'s `id` is the same for the same session and start, and differs when either differs.

### Requirement: A session's end closes its window

Lunamill SHALL behave as this line says: `lunamill session-end` and the sweep close the window from the clock's start to the time of the session's last transcript entry, with what the clock held, and restart the clock there, keeping where its next cost note measures from. With no clock they close none, and still send.

#### Scenario: A session's end closes its window

- **WHEN** `lunamill session-end` or the sweep runs for a session
- **THEN** `lunamill session-end` and the sweep close the window from the clock's start to the time of the session's last transcript entry, with what the clock held, and restart the clock there, keeping where its next cost note measures from. With no clock they close none, and still send.

### Requirement: One closer at a time

Lunamill SHALL behave as this line says: One closer at a time holds a session's lock. A closer that finds the clock already restarted at or after the end it would close closes nothing, so a session's windows never overlap.

#### Scenario: One closer at a time

- **WHEN** two closers reach the same session
- **THEN** One closer at a time holds a session's lock. A closer that finds the clock already restarted at or after the end it would close closes nothing, so a session's windows never overlap.

### Requirement: The window event's schema

Lunamill SHALL behave as this line says: `validateEvent` accepts a `session.work` whose `data.start` is a time not after its `at`, and refuses any other.

#### Scenario: The window event's schema

- **WHEN** `validateEvent` checks a `session.work`
- **THEN** `validateEvent` accepts a `session.work` whose `data.start` is a time not after its `at`, and refuses any other.

### Requirement: A stage starts with the skill that started it

Lunamill SHALL behave as this line says: When `lunamill ticket claim N` or `lunamill ticket refining N` runs in a session whose clock is running, and the innermost skill open in the session's transcript at that moment started after the clock's start and has had no message come in since it started, the window it closes ends 1 ms before that skill's start, and the clock starts there, with ticket N and its stage, and no pull request. Runs are read as `telemetry-runs` reads them.

#### Scenario: A stage starts with the skill that started it

- **WHEN** `lunamill ticket claim N` or `lunamill ticket refining N` runs in a session whose clock is running, and the innermost skill open in the session's transcript at that moment started after the clock's start and has had no message come in since it started
- **THEN** the window it closes ends 1 ms before that skill's start, and the clock starts there, with ticket N and its stage, and no pull request. Runs are read as `telemetry-runs` reads them.

### Requirement: A stage starts at now

Lunamill SHALL behave as this line says: When no skill is open, or that skill started at or before the clock's start, or a message came in after it started, or the transcript cannot be read, the window ends and the clock starts at now.

#### Scenario: A stage starts at now

- **WHEN** no skill is open, or that skill started at or before the clock's start, or a message came in after it started, or the transcript cannot be read
- **THEN** the window ends and the clock starts at now.

### Requirement: A message that came in

Lunamill SHALL behave as this line says: A message that came in is a `user` transcript entry that is neither a tool's result nor marked `isMeta`. The entry of a skill a person typed is that skill's start, not a message after it.

#### Scenario: A message that came in

- **WHEN** a `user` transcript entry is read after a skill's start
- **THEN** it is a message that came in unless it is a tool's result or marked `isMeta`. The entry of a skill a person typed is that skill's start, not a message after it.

### Requirement: A stage's start with telemetry off

Lunamill SHALL behave as this line says: "A stage starts with the skill that started it", "A stage starts at now", and "A message that came in" hold the same with telemetry on or off.

#### Scenario: A stage's start with telemetry off

- **WHEN** `claim` or `refining` runs with telemetry off
- **THEN** the window's end and the clock's start are as with telemetry on.

### Requirement: A clock holds its pull request's repository

Lunamill SHALL behave as this line says: A session's clock also holds the repository of its pull request, while it holds one. `lunamill pr cost P` writes the repository it ran in. A `lunamill ticket` command that leaves the clock with no pull request leaves it with no such repository.

#### Scenario: A clock holds its pull request's repository

- **WHEN** `lunamill pr cost P`, or a `lunamill ticket` command, writes a session's clock
- **THEN** the clock holds the repository `lunamill pr cost P` ran in, or no repository when a `lunamill ticket` command leaves it with no pull request.

### Requirement: A window with a pull request is sent under its repository

Lunamill SHALL behave as this line says: A window with a pull request is sent under that pull request's repository: the one the `lunamill pr cost` that closed it ran in, or the one the clock held when `claim`, `refining`, a session's end, or the sweep closed it.

#### Scenario: A window with a pull request is sent under its repository

- **WHEN** a window with a pull request is sent
- **THEN** it is sent under that pull request's repository: the one the `lunamill pr cost` that closed it ran in, or the one the clock held when `claim`, `refining`, a session's end, or the sweep closed it.

### Requirement: A window a command closed is sent under the command's repository

Lunamill SHALL behave as this line says: A window with no pull request that a command closed is sent under the repository that command ran in.

#### Scenario: A window a command closed is sent under the command's repository

- **WHEN** a window with no pull request that a command closed is sent
- **THEN** it is sent under the repository that command ran in.

### Requirement: Other windows are sent under the session's repository

Lunamill SHALL behave as this line says: A window with no pull request that a session's end or the sweep closed, and a window whose clock held a pull request with no repository, are sent under the session record's repository.

#### Scenario: Other windows are sent under the session's repository

- **WHEN** a window with no pull request that a session's end or the sweep closed, or a window whose clock held a pull request with no repository, is sent
- **THEN** it is sent under the session record's repository.

### Requirement: A clock holds a batch

Lunamill SHALL behave as this line says: A session's clock also holds the tickets of a batch, or none.

#### Scenario: A clock holds a batch

- **WHEN** a session's clock is read
- **THEN** A session's clock also holds the tickets of a batch, or none.

### Requirement: A batch starts

Lunamill SHALL behave as this line says: When `lunamill ticket refining` is given two or more keys and two or more join, it closes the window as it does with one key, and leaves the clock with no ticket, no pull request, stage `refine`, and the tickets that joined as its batch. When one joins, the clock is left as `refining` with that one key leaves it, with no batch. When none joins, the clock is left as it was.

#### Scenario: A batch starts

- **WHEN** `lunamill ticket refining` is given two or more keys and two or more join
- **THEN** it closes the window as it does with one key, and leaves the clock with no ticket, no pull request, stage `refine`, and the tickets that joined as its batch. When one joins, the clock is left as `refining` with that one key leaves it, with no batch. When none joins, the clock is left as it was.

### Requirement: A cost note in a batch

Lunamill SHALL behave as this line says: While the clock holds a batch, a cost-note command for a ticket closes the window naming no ticket and stage `refine`, and the clock keeps its batch. `lunamill ticket claim N`, or `lunamill ticket refining` with one key, leaves the clock with no batch.

#### Scenario: A cost note in a batch

- **WHEN** a command moves or closes a clock that holds a batch
- **THEN** While the clock holds a batch, a cost-note command for a ticket closes the window naming no ticket and stage `refine`, and the clock keeps its batch. `lunamill ticket claim N`, or `lunamill ticket refining` with one key, leaves the clock with no batch.

### Requirement: A tied agent's window

Lunamill SHALL behave as this line says: Each agent recorded as working for a ticket ("An agent tied to its ticket" in `refine-several`) has a window of its own, which starts when it was recorded. Whenever the session's window closes, by a cost-note command, a clock restart, `lunamill session-end`, or the sweep, each such agent's window closes at the same end when its transcript has an entry after the window's start, and its next window starts there.

#### Scenario: A tied agent's window

- **WHEN** an agent is recorded as working for a ticket
- **THEN** Each agent recorded as working for a ticket ("An agent tied to its ticket" in `refine-several`) has a window of its own, which starts when it was recorded. Whenever the session's window closes, by a cost-note command, a clock restart, `lunamill session-end`, or the sweep, each such agent's window closes at the same end when its transcript has an entry after the window's start, and its next window starts there.

### Requirement: A tied agent's window event

Lunamill SHALL behave as this line says: With telemetry on, each window of "A tied agent's window" that closes sends one `session.work`: its `ticket` is the agent's ticket, its `stage` is `refine`, its `session` is the agent's own session ID ("A session of its own" in `telemetry-agent-session`), and its `data.start`, `at`, and `id` are as for any window. So no session's windows overlap. "A window of a repository that is off" and "A clock notes its pull request's repository is off" say which windows send none.

#### Scenario: A tied agent's window event

- **WHEN** a window of "A tied agent's window" closes with telemetry on
- **THEN** With telemetry on, each window of "A tied agent's window" that closes sends one `session.work`: its `ticket` is the agent's ticket, its `stage` is `refine`, its `session` is the agent's own session ID ("A session of its own" in `telemetry-agent-session`), and its `data.start`, `at`, and `id` are as for any window. So no session's windows overlap. "A window of a repository that is off" and "A clock notes its pull request's repository is off" say which windows send none.

### Requirement: A window of a repository that is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A window of a repository that is off

- **WHEN** a `lunamill ticket` or `lunamill pr` command closes a window that is sent under the repository the command ran in, a tied agent's window included, and that checkout's telemetry is off or its config can't be read
- **THEN** no `session.work` is sent for the window, then or later. The clock restarts and the cost note is posted as today, and the session's other events are sent as `telemetry-session-send` says.

### Requirement: A clock notes its pull request's repository is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A clock notes its pull request's repository is off

- **WHEN** `lunamill pr cost P` runs in a checkout whose telemetry is off or whose config can't be read
- **THEN** the clock notes it beside the pull request's repository, for as long as it holds that repository. When `claim`, `refining`, a session's end, or the sweep closes a window whose clock holds the note, no `session.work` is sent for it, and the clock restarts as today.
