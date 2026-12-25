# telemetry-requests Specification

## Purpose

The `session.request` event: one for each request a session made to a model, what it holds, its ID, and when a send leaves the newest one out.

## Requirements

### Requirement: One event for each request

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: One event for each request

- **WHEN** a send is made with telemetry on
- **THEN** With telemetry on, a send sends one `session.request` for each request to a model in the session's transcripts, its agents' included, whose last entry is at or after the moment the session sends from. Its `data` holds the model, the five token counts, and `usd`, as a `session.usage` holds them today, and `agent`. Its `at` is the time of the request's last entry. Its `ticket`, `pr`, and `stage` are null.

### Requirement: A request written as several entries

Lunamill SHALL behave as this line says: A request written as several entries is one event, with the counts of its last entry.

#### Scenario: A request written as several entries

- **WHEN** a request is written as several transcript entries
- **THEN** A request written as several entries is one event, with the counts of its last entry.

### Requirement: The agent a request belongs to

Lunamill SHALL behave as this line says: `data.agent` is null for a request in the session's own transcript. For one in an agent's transcript it is the `toolUseId` in that agent's `.meta.json`. A request both transcripts hold belongs to the one whose entry for it is earliest.

#### Scenario: The agent a request belongs to

- **WHEN** a request is read from a transcript
- **THEN** `data.agent` is null for a request in the session's own transcript. For one in an agent's transcript it is the `toolUseId` in that agent's `.meta.json`. A request both transcripts hold belongs to the one whose entry for it is earliest.

### Requirement: One ID for a request

Lunamill SHALL behave as this line says: A `session.request`'s `id` is the same for the same request ID, whichever session, transcript, or sender it comes from, and differs for another. For an entry with no request ID it is made from the model's ID for the message, and with neither, from the entry's `uuid`.

#### Scenario: One ID for a request

- **WHEN** a `session.request` is made
- **THEN** A `session.request`'s `id` is the same for the same request ID, whichever session, transcript, or sender it comes from, and differs for another. For an entry with no request ID it is made from the model's ID for the message, and with neither, from the entry's `uuid`.

### Requirement: The newest request waits

Lunamill SHALL behave as this line says: A send made by a command of line 14 or 15 leaves out a transcript's newest request when no entry follows its last one. `lunamill session-end` and the sweep send it.

#### Scenario: The newest request waits

- **WHEN** a command of line 14 or 15 makes a send
- **THEN** A send made by a command of line 14 or 15 leaves out a transcript's newest request when no entry follows its last one. `lunamill session-end` and the sweep send it.

### Requirement: The request event's schema

Lunamill SHALL behave as this line says: `validateEvent` accepts a `session.request` with a model, the five counts as whole numbers of 0 or more, a `usd` of 0 or more or none, and an `agent` that is null or text, and refuses any other.

#### Scenario: The request event's schema

- **WHEN** `validateEvent` checks a `session.request`
- **THEN** `validateEvent` accepts a `session.request` with a model, the five counts as whole numbers of 0 or more, a `usd` of 0 or more or none, and an `agent` that is null or text, and refuses any other.

### Requirement: Nothing read with telemetry off

Lunamill SHALL behave as this line says: With telemetry off or no key, no transcript is read and no event is recorded or sent.

#### Scenario: Nothing read with telemetry off

- **WHEN** telemetry is off or there is no key
- **THEN** With telemetry off or no key, no transcript is read and no event is recorded or sent.
