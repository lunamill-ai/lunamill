# telemetry-agent-session Specification

## Purpose

Sends an agent that works for one ticket of several as a session of its own, so what it spent and how long it worked are placed on that ticket.

## Requirements

### Requirement: A session of its own

Lunamill SHALL behave as this line says: An agent recorded as working for a ticket is sent as a session of its own. Every `session.request`, `session.working`, `run.started`, and `run.ended` read from that agent's transcript carries, as `session`, an ID made from the session's ID and the agent's run ID, which is the `toolUseId` in its `.meta.json`. The ID is a UUID, and is the same wherever it is made.

#### Scenario: A session of its own

- **WHEN** a send reads the transcript of an agent recorded as working for a ticket
- **THEN** An agent recorded as working for a ticket is sent as a session of its own. Every `session.request`, `session.working`, `run.started`, and `run.ended` read from that agent's transcript carries, as `session`, an ID made from the session's ID and the agent's run ID, which is the `toolUseId` in its `.meta.json`. The ID is a UUID, and is the same wherever it is made.

### Requirement: Its working time

Lunamill SHALL behave as this line says: That agent's `session.working` stretches are worked out from its transcript alone, and the session's own stretches leave that transcript out.

#### Scenario: Its working time

- **WHEN** a send works out the working time of a session with such an agent
- **THEN** That agent's `session.working` stretches are worked out from its transcript alone, and the session's own stretches leave that transcript out.

### Requirement: The rest of its events

Lunamill SHALL behave as this line says: Everything else in those events is as today: a request's `id` and `agent`, and a run's `run`, `parent`, and IDs.

#### Scenario: The rest of its events

- **WHEN** those events are made
- **THEN** Everything else in those events is as today: a request's `id` and `agent`, and a run's `run`, `parent`, and IDs.

### Requirement: An agent with no ticket

Lunamill SHALL behave as this line says: An agent no ticket is recorded for is sent under its session, as today.

#### Scenario: An agent with no ticket

- **WHEN** a send reads the transcript of an agent no ticket is recorded for
- **THEN** An agent no ticket is recorded for is sent under its session, as today.
