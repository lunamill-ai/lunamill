## ADDED Requirements

### Requirement: The telemetry key's page

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The telemetry key's page

- **WHEN** the docs are read
- **THEN** `docs/reference/config/` also holds `telemetry.md`, the page under "Proposed docs" in ticket 153: its title is `` `telemetry` ``, its third line is `_Early access: app.lunamill.ai is invite-only for now._`, and it has an entry for `telemetry` and one for `telemetry.detail`.

### Requirement: The other pages on the telemetry key

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The other pages on the telemetry key

- **WHEN** the docs are read
- **THEN** `docs/usage/README.md`, `docs/usage/commands.md`, `docs/usage/what-is-sent.md`, and "What is built" in `docs/developing.md` read as "The other docs pages that change" in ticket 153 gives them, and no page marks the repository's setting _Planned_. `docs/reference/config/README.md` does not list `telemetry`. The sentence of `docs/usage/README.md` that lists what Lunamill keeps about each session on a machine ends "when it started, and whether it ran paused, in a repository that turned usage reporting off, or in one that sends no skill or agent names."
