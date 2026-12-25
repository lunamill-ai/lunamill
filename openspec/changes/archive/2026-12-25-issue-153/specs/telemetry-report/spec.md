## ADDED Requirements

### Requirement: A report where telemetry is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A report where telemetry is off

- **WHEN** `lunamill telemetry report` runs in a checkout whose telemetry is off, by hand or in the Report job, with a key and with or without `--pr` or `--days`
- **THEN** it reads nothing from the ticket system, the board, or the code host, sends nothing, the events cloud runs kept included, prints `Telemetry is off: sent nothing.`, and exits 0.
