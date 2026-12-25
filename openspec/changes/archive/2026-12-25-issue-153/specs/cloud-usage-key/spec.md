## ADDED Requirements

### Requirement: No question where a repository turns telemetry off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No question where a repository turns telemetry off

- **WHEN** `lunamill init` runs in a repository on a personal account whose config in effect, from `.lunamill/config.yaml` or a preset, has telemetry off
- **THEN** it asks nothing about the usage of builds in the cloud and requests no key, on a first run with a preset included.

### Requirement: No question where an organization's preset turns telemetry off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No question where an organization's preset turns telemetry off

- **WHEN** `lunamill init --org` runs and the organization's `lunamill-preset.yaml` has `telemetry: false`, or a `telemetry` block with `enabled: false`
- **THEN** it asks nothing about the usage of builds in the cloud and requests no key. With no `LUNAMILL_TELEMETRY_TOKEN` stored it prints nothing about usage.

### Requirement: The usage row where the preset turns telemetry off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The usage row where the preset turns telemetry off

- **WHEN** `lunamill init --org` runs, ORG stores `LUNAMILL_TELEMETRY_TOKEN`, the machine's telemetry is on, and the preset turns telemetry off
- **THEN** the `usage` row reads `off: lunamill-preset.yaml sets telemetry: false. The secret stays stored for repositories that set telemetry: true.` in place of the `on:` text.

## MODIFIED Requirements

### Requirement: The question in init --org

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The question in init --org

- **WHEN** `lunamill init --org ADDRESS` runs on a machine whose telemetry is on, as `lunamill telemetry status` reports "On", and ORG stores no `LUNAMILL_TELEMETRY_TOKEN`, and the organization's preset does not turn telemetry off
- **THEN** it asks `Send the usage of builds in the cloud to lunamill.ai, as this machine sends its own? Each session's models, tokens, cost, and outcome, by repository and ticket, never code or prompts. Press Enter for yes:` after the poller's question and before the plan, and Enter answers yes.

### Requirement: The question in a personal repository

Lunamill SHALL behave as this line says: When `lunamill init` runs in a repository on a personal account, with builds in the cloud or the review among the parts on after this run, on a machine whose telemetry is on, the repository has no `LUNAMILL_TELEMETRY_TOKEN`, and its config in effect does not turn telemetry off, it asks the same question before "Go ahead?", and on yes the plan's `secrets` row names `LUNAMILL_TELEMETRY_TOKEN`.

#### Scenario: The question in a personal repository

- **WHEN** `lunamill init` runs in a repository on a personal account, with builds in the cloud or the review among the parts on after this run, on a machine whose telemetry is on, the repository has no `LUNAMILL_TELEMETRY_TOKEN`, and its config in effect does not turn telemetry off
- **THEN** it asks the same question before "Go ahead?", and on yes the plan's `secrets` row names `LUNAMILL_TELEMETRY_TOKEN`.

### Requirement: The usage row on a run again

Lunamill SHALL behave as this line says: When `lunamill init --org` runs and ORG stores `LUNAMILL_TELEMETRY_TOKEN`, on a machine whose telemetry is on, and the organization's preset does not turn telemetry off, it asks nothing about usage, and prints the row `usage` reading `on: cloud builds send their usage to lunamill.ai. To stop: gh secret delete LUNAMILL_TELEMETRY_TOKEN --org ORG`, after `✓ ORG is set up. Nothing to do.`, or before the plan when there is other work.

#### Scenario: The usage row on a run again

- **WHEN** `lunamill init --org` runs and ORG stores `LUNAMILL_TELEMETRY_TOKEN`, on a machine whose telemetry is on, and the organization's preset does not turn telemetry off
- **THEN** it asks nothing about usage, and prints the row `usage` reading `on: cloud builds send their usage to lunamill.ai. To stop: gh secret delete LUNAMILL_TELEMETRY_TOKEN --org ORG`, after `✓ ORG is set up. Nothing to do.`, or before the plan when there is other work.
