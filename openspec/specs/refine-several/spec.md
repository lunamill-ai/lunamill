# refine-several Specification

## Purpose

Says which of several named tickets a session refines at once, and ties each agent it starts to the one ticket it works for, which it cannot write to itself.

## Requirements

### Requirement: Several keys

Lunamill SHALL behave as this line says: When `lunamill ticket refining` is given two or more keys, it does for each, in the order given, what it does for one, and prints `#51  refining` for it, unless "A closed ticket", "A ticket another session is refining", or "A key that is no ticket" passes it over.

#### Scenario: Several keys

- **WHEN** `lunamill ticket refining` is given two or more keys
- **THEN** it does for each, in the order given, what it does for one, and prints `#51  refining` for it, unless "A closed ticket", "A ticket another session is refining", or "A key that is no ticket" passes it over.

### Requirement: A closed ticket

Lunamill SHALL behave as this line says: A closed ticket is passed over, with `#48  not refining: closed`.

#### Scenario: A closed ticket

- **WHEN** a key names a closed ticket
- **THEN** A closed ticket is passed over, with `#48  not refining: closed`.

### Requirement: A ticket another session is refining

Lunamill SHALL behave as this line says: A ticket whose newest marker is another session's `refining`, and that `lunamill status` would not mark stale, is passed over, with `#57  not refining: being refined in another session, local 502d66cf`. One it would mark stale joins, as naming that ticket alone takes it over today. A ticket whose newest marker is `waiting` or `refined` joins.

#### Scenario: A ticket another session is refining

- **WHEN** a ticket is named with others
- **THEN** A ticket whose newest marker is another session's `refining`, and that `lunamill status` would not mark stale, is passed over, with `#57  not refining: being refined in another session, local 502d66cf`. One it would mark stale joins, as naming that ticket alone takes it over today. A ticket whose newest marker is `waiting` or `refined` joins.

### Requirement: A key that is no ticket

Lunamill SHALL behave as this line says: A key that is no ticket is passed over, with `#999  not refining: no such ticket`. A key given twice counts once.

#### Scenario: A key that is no ticket

- **WHEN** a key names no ticket, or is given twice
- **THEN** A key that is no ticket is passed over, with `#999  not refining: no such ticket`. A key given twice counts once.

### Requirement: The exit code

Lunamill SHALL behave as this line says: With two or more keys it exits 0 when at least one ticket joined, and 1 when none did. With one key it prints and exits as today.

#### Scenario: The exit code

- **WHEN** `lunamill ticket refining` ends
- **THEN** With two or more keys it exits 0 when at least one ticket joined, and 1 when none did. With one key it prints and exits as today.

### Requirement: An agent tied to its ticket

Lunamill SHALL behave as this line says: While a session's clock holds a batch ("A batch starts" in `telemetry-windows`), when the session starts an agent whose prompt's first line is `lunamill-ticket: KEY` and KEY is in the batch, Lunamill records, before the agent starts, that the agent works for KEY, and when.

#### Scenario: An agent tied to its ticket

- **WHEN** a session's clock holds a batch ("A batch starts" in `telemetry-windows`), when the session starts an agent whose prompt's first line is `lunamill-ticket: KEY` and KEY is in the batch
- **THEN** Lunamill records, before the agent starts, that the agent works for KEY, and when.

### Requirement: A reader that names no ticket

Lunamill SHALL behave as this line says: When a session starts a `lunamill-ticket-reader` agent whose prompt's first line names no ticket of its clock's batch, or its clock holds no batch, the start is refused, and the session is shown `Blocked by lunamill guard agent: a lunamill-ticket-reader's prompt starts with the line "lunamill-ticket: KEY", for a ticket this session is refining with others.`

#### Scenario: A reader that names no ticket

- **WHEN** a session starts a `lunamill-ticket-reader` agent whose prompt's first line names no ticket of its clock's batch, or its clock holds no batch
- **THEN** the start is refused, and the session is shown `Blocked by lunamill guard agent: a lunamill-ticket-reader's prompt starts with the line "lunamill-ticket: KEY", for a ticket this session is refining with others.`

### Requirement: An agent that names no ticket of the batch

Lunamill SHALL behave as this line says: While a session's clock holds a batch, a `lunamill-ticket-readiness` agent whose prompt's first line names no ticket of the batch is refused with the same line, naming that agent. An agent of any type whose first line is `lunamill-ticket: KEY` for a KEY outside the batch is refused, with `Blocked by lunamill guard agent: #99 is not a ticket this session is refining with others.`

#### Scenario: An agent that names no ticket of the batch

- **WHEN** a session's clock holds a batch and it starts such an agent
- **THEN** While a session's clock holds a batch, a `lunamill-ticket-readiness` agent whose prompt's first line names no ticket of the batch is refused with the same line, naming that agent. An agent of any type whose first line is `lunamill-ticket: KEY` for a KEY outside the batch is refused, with `Blocked by lunamill guard agent: #99 is not a ticket this session is refining with others.`

### Requirement: Any other agent

Lunamill SHALL behave as this line says: Any other agent starts as today, and nothing is recorded for it.

#### Scenario: Any other agent

- **WHEN** any other agent starts
- **THEN** Any other agent starts as today, and nothing is recorded for it.

### Requirement: What a reader may run

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What a reader may run

- **WHEN** a `lunamill-ticket-reader` agent runs a `lunamill ticket` command other than `view`, `answers`, `list`, `blockers`, `supports`, `link`, `branch`, `next`, `label` with `--was-removed`, or `repositories` without `--set` or `--add`, or any `lunamill pr` or `lunamill follow-up` command
- **THEN** the command is refused, with `Blocked by lunamill guard reader: a reader writes nothing to a ticket or a pull request. Hand what you found back to the session that started you.`

### Requirement: The hook on an agent

Lunamill SHALL behave as this line says: `lunamill sync` writes, beside the hooks it writes today, a `PreToolUse` hook matching `Agent|Task` that runs `lunamill guard agent`. `lunamill remove` removes it. `lunamill doctor` says `.claude/settings.json` has Lunamill's hooks only when each hook `lunamill sync` writes is there, by its event, its matcher, and its command, so it fails without this one.

#### Scenario: The hook on an agent

- **WHEN** `lunamill sync`, `lunamill remove`, or `lunamill doctor` runs
- **THEN** `lunamill sync` writes, beside the hooks it writes today, a `PreToolUse` hook matching `Agent|Task` that runs `lunamill guard agent`. `lunamill remove` removes it. `lunamill doctor` says `.claude/settings.json` has Lunamill's hooks only when each hook `lunamill sync` writes is there, by its event, its matcher, and its command, so it fails without this one.

### Requirement: A tied agent's row

Lunamill SHALL behave as this line says: When an agent other than a reader, recorded as working for ticket N, stops, its run is recorded in N's "Reviewers in this session" comment as a reviewer's run is today, so `lunamill status` lists it under N. A reader's run is not recorded there.

#### Scenario: A tied agent's row

- **WHEN** an agent other than a reader, recorded as working for ticket N, stops
- **THEN** its run is recorded in N's "Reviewers in this session" comment as a reviewer's run is today, so `lunamill status` lists it under N. A reader's run is not recorded there.

### Requirement: A reader notes no correction

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A reader notes no correction

- **WHEN** a `lunamill-ticket-reader` agent runs `lunamill corrections add`
- **THEN** it is refused as any other write of its is. `lunamill corrections list` is let through.
