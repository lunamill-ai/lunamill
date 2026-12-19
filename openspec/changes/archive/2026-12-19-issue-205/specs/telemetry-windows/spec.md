## REMOVED Requirements

### Requirement: A clock moved to new work

**Reason**: The window `claim` or `refining` closes ends just before the skill that ran the command, when there is one, as "A stage starts with the skill that started it" says, and at now otherwise, as "A stage starts at now" says.

**Migration**: None.

## ADDED Requirements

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
