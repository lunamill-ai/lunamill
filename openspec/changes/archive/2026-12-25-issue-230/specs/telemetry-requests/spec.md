## MODIFIED Requirements

### Requirement: One event for each request

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: One event for each request

- **WHEN** a send is made with telemetry on
- **THEN** With telemetry on, a send sends one `session.request` for each request to a model in the session's transcripts, its agents' included, whose last entry is at or after the moment the session sends from. Its `data` holds the model, the five token counts, and `usd`, as a `session.usage` holds them today, and `agent`. Its `at` is the time of the request's last entry. Its `ticket`, `pr`, and `stage` are null.
