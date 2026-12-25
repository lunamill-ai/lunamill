## MODIFIED Requirements

### Requirement: Stretches of working time

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Stretches of working time

- **WHEN** a send is made with telemetry on
- **THEN** With telemetry on, a send sends one `session.working` for each stretch of the session's active time that ends after the moment the session sends from. A stretch is the active time with no idle time inside it, across the session's transcripts, less those of an agent recorded as working for a ticket, whose stretches are its own session's. Its `data.start` is the stretch's start, or that moment when the stretch started before it, and its `at` is its end. Its `ticket`, `pr`, and `stage` are null.
