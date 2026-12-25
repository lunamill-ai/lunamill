# pr-ticket Specification

## Purpose

Which ticket a pull request builds, as Lunamill states it to app.lunamill.ai, and that no other event about a pull request names one.

## Requirements

### Requirement: The pr.ticket event

Lunamill SHALL behave as this line says: The telemetry schema has an event type `pr.ticket` with empty `data`: its `pr` is the pull request, and its `ticket` the ticket the pull request builds, or null for none.

#### Scenario: The pr.ticket event

- **WHEN** an event of type `pr.ticket` is checked against the telemetry schema
- **THEN** it is kept with empty `data`: its `pr` is the pull request, and its `ticket` the ticket the pull request builds, or null for none.

### Requirement: A pull request opened for a ticket

Lunamill SHALL behave as this line says: When `lunamill pr open --ticket KEY` opens a pull request with telemetry on, it sends one `pr.ticket` naming the new pull request and KEY.

#### Scenario: A pull request opened for a ticket

- **WHEN** `lunamill pr open --ticket KEY` opens a pull request with telemetry on
- **THEN** it sends one `pr.ticket` naming the new pull request and KEY.

### Requirement: A pull request opened for no ticket

Lunamill SHALL behave as this line says: When `lunamill pr open` runs without `--ticket`, the `pr.ticket` it sends names no ticket.

#### Scenario: A pull request opened for no ticket

- **WHEN** `lunamill pr open` runs without `--ticket`
- **THEN** the `pr.ticket` it sends names no ticket.

### Requirement: A ticket pr open cannot read

Lunamill SHALL behave as this line says: When `lunamill pr open --ticket KEY` names a ticket the ticket system cannot read, or there is no ticket system, it opens nothing, prints the ticket system's error (or `No ticket system to read links with.`, as `pr push` does), and exits 1.

#### Scenario: A ticket pr open cannot read

- **WHEN** `lunamill pr open --ticket KEY` names a ticket the ticket system cannot read, or there is no ticket system
- **THEN** it opens nothing, prints the ticket system's error (or `No ticket system to read links with.`, as `pr push` does), and exits 1.

### Requirement: Stating a pull request's ticket

Lunamill SHALL behave as this line says: When `lunamill pr ticket N KEY` runs with telemetry on, it sends one `pr.ticket` naming N and KEY, timed now, prints `#N now builds KEY.` (with KEY as `lunamill ticket` writes a ticket, such as `#37`), and exits 0.

#### Scenario: Stating a pull request's ticket

- **WHEN** `lunamill pr ticket N KEY` runs with telemetry on
- **THEN** it sends one `pr.ticket` naming N and KEY, timed now, prints `#N now builds KEY.` (with KEY as `lunamill ticket` writes a ticket, such as `#37`), and exits 0.

### Requirement: Stating a pull request builds no ticket

Lunamill SHALL behave as this line says: When `lunamill pr ticket N --none` runs with telemetry on, it sends one `pr.ticket` naming N and no ticket, prints `#N now builds no ticket.`, and exits 0.

#### Scenario: Stating a pull request builds no ticket

- **WHEN** `lunamill pr ticket N --none` runs with telemetry on
- **THEN** it sends one `pr.ticket` naming N and no ticket, prints `#N now builds no ticket.`, and exits 0.

### Requirement: Stating with telemetry off

Lunamill SHALL behave as this line says: When telemetry is off or there is no key, `lunamill pr ticket` sends nothing, prints `✗ Telemetry is off. lunamill telemetry status says why.`, and exits 1, as `lunamill telemetry flush` does.

#### Scenario: Stating with telemetry off

- **WHEN** telemetry is off or there is no key
- **THEN** `lunamill pr ticket` sends nothing, prints `✗ Telemetry is off. lunamill telemetry status says why.`, and exits 1, as `lunamill telemetry flush` does.

### Requirement: Stating what cannot be read

Lunamill SHALL behave as this line says: When N is not a pull request, or KEY a ticket the ticket system cannot read, `lunamill pr ticket` sends nothing, prints the code host's or the ticket system's error, and exits 1.

#### Scenario: Stating what cannot be read

- **WHEN** N is not a pull request, or KEY a ticket the ticket system cannot read
- **THEN** `lunamill pr ticket` sends nothing, prints the code host's or the ticket system's error, and exits 1.

### Requirement: Stating with neither or both

Lunamill SHALL behave as this line says: When `lunamill pr ticket` gets neither KEY nor `--none`, or both, it prints the usage and exits 1.

#### Scenario: Stating with neither or both

- **WHEN** `lunamill pr ticket` gets neither KEY nor `--none`, or both
- **THEN** it prints the usage and exits 1.

### Requirement: Other pull request events name no ticket

Lunamill SHALL behave as this line says: Every event that names a pull request, other than `pr.ticket`, names no ticket, the `session.work` of `lunamill pr cost` included.

#### Scenario: Other pull request events name no ticket

- **WHEN** a command sends an event that names a pull request, other than `pr.ticket`
- **THEN** Every event that names a pull request, other than `pr.ticket`, names no ticket, the `session.work` of `lunamill pr cost` included.

### Requirement: Stating where the repository's telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Stating where the repository's telemetry is off

- **WHEN** `lunamill pr ticket` runs in a checkout whose telemetry is off or whose config can't be read
- **THEN** it sends nothing, prints `✗ Telemetry is off. lunamill telemetry status says why.`, and exits 1.
