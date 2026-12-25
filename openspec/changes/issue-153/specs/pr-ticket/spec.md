## ADDED Requirements

### Requirement: Stating where the repository's telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Stating where the repository's telemetry is off

- **WHEN** `lunamill pr ticket` runs in a checkout whose telemetry is off or whose config can't be read
- **THEN** it sends nothing, prints `✗ Telemetry is off. lunamill telemetry status says why.`, and exits 1.
