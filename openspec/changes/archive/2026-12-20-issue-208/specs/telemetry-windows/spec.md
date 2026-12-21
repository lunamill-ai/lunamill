## ADDED Requirements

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

Lunamill SHALL behave as this line says: With telemetry on, each window of "A tied agent's window" that closes sends one `session.work`: its `ticket` is the agent's ticket, its `stage` is `refine`, its `session` is the agent's own session ID ("A session of its own" in `telemetry-agent-session`), and its `data.start`, `at`, and `id` are as for any window. So no session's windows overlap.

#### Scenario: A tied agent's window event

- **WHEN** a window of "A tied agent's window" closes with telemetry on
- **THEN** With telemetry on, each window of "A tied agent's window" that closes sends one `session.work`: its `ticket` is the agent's ticket, its `stage` is `refine`, its `session` is the agent's own session ID ("A session of its own" in `telemetry-agent-session`), and its `data.start`, `at`, and `id` are as for any window. So no session's windows overlap.
