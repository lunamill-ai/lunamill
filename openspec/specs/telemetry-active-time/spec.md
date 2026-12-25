# telemetry-active-time Specification

## Purpose

How long a session worked, as Lunamill measures it from a session's transcripts or a cloud run's duration, and the `session.active` event it sends to lunamill.ai beside the session's usage.

## Requirements

### Requirement: Nothing read with telemetry off

Lunamill SHALL behave as this line says: When telemetry is off or there is no key, no transcript is read for active time and nothing is sent.

#### Scenario: Nothing read with telemetry off

- **WHEN** telemetry is off or there is no key
- **THEN** no transcript is read for active time and nothing is sent.

### Requirement: Which transcript entries are read

Lunamill SHALL behave as this line says: Only `user` and `assistant` transcript entries with a timestamp are read, in timestamp order within each transcript file. Every other entry type (`system`, `attachment`, `api-request`, `queue-operation`, and the rest) is skipped and does not end a gap.

#### Scenario: Which transcript entries are read

- **WHEN** a session's transcripts are read for active time
- **THEN** only `user` and `assistant` transcript entries with a timestamp are read, in timestamp order within each transcript file. Every other entry type (`system`, `attachment`, `api-request`, `queue-operation`, and the rest) is skipped and does not end a gap.

### Requirement: What counts as working

Lunamill SHALL behave as this line says: Active time is the sum of the gaps between consecutive read entries, from the last note on, where the later entry is a model reply (`assistant`) or a tool's result (a `user` entry whose content is only `tool_result` blocks).

#### Scenario: What counts as working

- **WHEN** a session's transcripts are read for active time
- **THEN** active time is the sum of the gaps between consecutive read entries, from the last note on, where the later entry is a model reply (`assistant`) or a tool's result (a `user` entry whose content is only `tool_result` blocks).

### Requirement: Waiting on a person or a task

Lunamill SHALL behave as this line says: When the later entry is any other `user` entry, such as a message a person typed, a background task's notification, or a meta entry, the gap counts as idle.

#### Scenario: Waiting on a person or a task

- **WHEN** the later entry is any other `user` entry, such as a message a person typed, a background task's notification, or a meta entry
- **THEN** the gap counts as idle.

### Requirement: Long gaps

Lunamill SHALL behave as this line says: When a gap that ends in a model reply is longer than 10 minutes, it counts as idle. When a gap that ends in a tool's result is longer than 10 minutes, its first 10 minutes count, from the entry before it.

#### Scenario: Long gaps

- **WHEN** a gap longer than 10 minutes ends in a model reply, or in a tool's result
- **THEN** the first counts as idle, and the second counts its first 10 minutes, from the entry before it.

### Requirement: Waiting on checks, a watch, or a sleep

Lunamill SHALL behave as this line says: When the later entry is the result of a shell command that runs `lunamill pr wait-checks`, `lunamill pr watch`, or `sleep`, the gap counts as idle.

#### Scenario: Waiting on checks, a watch, or a sleep

- **WHEN** the later entry is the result of a shell command that runs `lunamill pr wait-checks`, `lunamill pr watch`, or `sleep`
- **THEN** the gap counts as idle.

### Requirement: Subagents counted once

Lunamill SHALL behave as this line says: Each transcript file's active gaps become time intervals, and the intervals of the main transcript and its subagents' are merged before summing, so time where they overlap counts once.

#### Scenario: Subagents counted once

- **WHEN** a session's transcripts are read for active time
- **THEN** each transcript file's active gaps become time intervals, and the intervals of the main transcript and its subagents' are merged before summing, so time where they overlap counts once.

### Requirement: An unknown stage

Lunamill SHALL behave as this line says: When `--stage` names anything other than `build` or `answer`, `lunamill pr cost` prints its usage and exits 1, and posts no note.

#### Scenario: An unknown stage

- **WHEN** `--stage` names anything other than `build` or `answer`
- **THEN** `lunamill pr cost` prints its usage and exits 1, and posts no note.

### Requirement: Answering a review is answer

Lunamill SHALL behave as this line says: When `lunamill-address-review` records its cost, it runs `lunamill pr cost PR --stage answer`.

#### Scenario: Answering a review is answer

- **WHEN** `lunamill-address-review` records its cost
- **THEN** it runs `lunamill pr cost PR --stage answer`.

### Requirement: The event's schema

Lunamill SHALL behave as this line says: When a `session.active` event's `data.ms` is missing, negative, or not an integer, `validateEvent` refuses it. A field other than `ms` in its data is dropped.

#### Scenario: The event's schema

- **WHEN** a `session.active` event's `data.ms` is missing, negative, or not an integer, or its data has another field
- **THEN** `validateEvent` refuses it in the first case, and drops the other field in the second.

### Requirement: Stretches of working time

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Stretches of working time

- **WHEN** a send is made with telemetry on
- **THEN** With telemetry on, a send sends one `session.working` for each stretch of the session's active time that ends after the moment the session sends from. A stretch is the active time with no idle time inside it, across the session's transcripts, less those of an agent recorded as working for a ticket, whose stretches are its own session's. Its `data.start` is the stretch's start, or that moment when the stretch started before it, and its `at` is its end. Its `ticket`, `pr`, and `stage` are null.

### Requirement: One ID for a stretch

Lunamill SHALL behave as this line says: A `session.working`'s `id` is the same for the same session, start, and end, and differs when any differs. A stretch that has grown since it was sent is sent again with its new end.

#### Scenario: One ID for a stretch

- **WHEN** a `session.working` is made
- **THEN** A `session.working`'s `id` is the same for the same session, start, and end, and differs when any differs. A stretch that has grown since it was sent is sent again with its new end.

### Requirement: The stretch event's schema

Lunamill SHALL behave as this line says: `validateEvent` accepts a `session.working` whose `data.start` is a time not after its `at`, and refuses any other.

#### Scenario: The stretch event's schema

- **WHEN** `validateEvent` checks a `session.working`
- **THEN** `validateEvent` accepts a `session.working` whose `data.start` is a time not after its `at`, and refuses any other.

### Requirement: A cloud run's working time

Lunamill SHALL behave as this line says: A cloud run's Publish sends one `session.working` from when the Session job started the agent to when it ended.

#### Scenario: A cloud run's working time

- **WHEN** a cloud run's Publish sends its events
- **THEN** A cloud run's Publish sends one `session.working` from when the Session job started the agent to when it ended.
