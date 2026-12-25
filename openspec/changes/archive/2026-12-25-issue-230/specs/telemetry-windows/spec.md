## MODIFIED Requirements

### Requirement: One event for each window

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: One event for each window

- **WHEN** a window is closed with telemetry on
- **THEN** With telemetry on, each closed window sends one `session.work`. Its `data.start` is the window's start, or the moment the session sends from when that is later, its `at` is the window's end, and its `ticket`, `pr`, and `stage` are the window's. A window with a pull request names no ticket. A window that ends at or before its start, or at or before that moment, sends nothing. A tied agent's window follows its session's moment.
