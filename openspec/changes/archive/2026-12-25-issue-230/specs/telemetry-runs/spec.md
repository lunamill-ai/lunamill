## MODIFIED Requirements

### Requirement: Run events in a send

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Run events in a send

- **WHEN** a send is made with telemetry on
- **THEN** With telemetry on, a send sends one `run.started` for each skill run and agent run that started at or after the moment the session sends from, and one `run.ended` for each end of one (line 35). A run that started before it sends neither, also when it ends after it. Their `ticket`, `pr`, and `stage` are null.
