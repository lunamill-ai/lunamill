## MODIFIED Requirements

### Requirement: Every event goes through emit

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Every event goes through emit

- **WHEN** a machine or a cloud run's Publish records a `session.request`, `run.started`, or `run.ended`
- **THEN** it goes through `emit`, which leaves out every run and every request's agent where the config says `telemetry.detail: stages` ("Detail stages leaves out runs and agents" in `telemetry-setting`). A session's send on a machine leaves them out before `emit`, for a session marked `stages` and for what is dated before its `namesFrom` ("A session found with detail stages" and "A session found with detail skills again" in `telemetry-session-send`).
