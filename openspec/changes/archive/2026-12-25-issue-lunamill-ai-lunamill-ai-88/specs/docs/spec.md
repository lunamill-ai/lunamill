## ADDED Requirements

### Requirement: Where the docs say how to delete usage

Lunamill SHALL behave as this line says: `docs/usage/dashboard.md` has a section "Delete what was sent", after "Keys", with the text under "Proposed docs" in the builder's notes.

#### Scenario: Where the docs say how to delete usage

- **WHEN** a reader opens `docs/usage/dashboard.md`
- **THEN** `docs/usage/dashboard.md` has a section "Delete what was sent", after "Keys", with the text under "Proposed docs" in the builder's notes.

### Requirement: What was sent stays until it is deleted

Lunamill SHALL behave as this line says: `docs/usage/README.md`, `docs/usage/what-is-sent.md`, and the Keys section of `docs/usage/dashboard.md` each say what was sent stays until it is deleted, in one sentence that links to that section.

#### Scenario: What was sent stays until it is deleted

- **WHEN** a reader opens `docs/usage/README.md`, `docs/usage/what-is-sent.md`, or the Keys section of `docs/usage/dashboard.md`
- **THEN** `docs/usage/README.md`, `docs/usage/what-is-sent.md`, and the Keys section of `docs/usage/dashboard.md` each say what was sent stays until it is deleted, in one sentence that links to that section.

### Requirement: Sending what a deletion covers

Lunamill SHALL behave as this line says: `docs/usage/cloud-builds.md`, where it says how to send a repository's past, says that what is dated before the dashboard's usage was last deleted isn't taken again.

#### Scenario: Sending what a deletion covers

- **WHEN** a reader opens `docs/usage/cloud-builds.md`
- **THEN** `docs/usage/cloud-builds.md`, where it says how to send a repository's past, says that what is dated before the dashboard's usage was last deleted isn't taken again.

### Requirement: The telemetry model on deleted events

Lunamill SHALL behave as this line says: `packages/telemetry/MODEL.md` no longer says stored events are never deleted: L5 says a dashboard's events are deleted only all at once, with every rollup made from them.

#### Scenario: The telemetry model on deleted events

- **WHEN** a reader opens `packages/telemetry/MODEL.md`
- **THEN** `packages/telemetry/MODEL.md` no longer says stored events are never deleted: L5 says a dashboard's events are deleted only all at once, with every rollup made from them.
