## ADDED Requirements

### Requirement: Explain prints telemetry

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Explain prints telemetry

- **WHEN** `lunamill config explain` runs, or `lunamill sync` writes the lock
- **THEN** it prints a `telemetry:` block after the `pr-review` block and before `merge`, always as a block with an `enabled` line and a `detail` line. Each is marked `# default` when nothing sets it, has no mark when only `.lunamill/config.yaml` sets it, `# NAME` when preset NAME sets it, and `# over NAME` when `.lunamill/config.yaml` replaces preset NAME's value.

## MODIFIED Requirements

### Requirement: Explain prints the file's order

Lunamill SHALL behave as this line says: When `lunamill config explain` runs, it prints `version`, `repository`, `presets`, `tickets`, `code-host`, `specs`, `commands`, `site`, `builds`, `cloud`, `plugins`, `pr-review`, `telemetry`, `merge`, and `rules`, in that order, with `cloud`, `merge.automatic`, and `merge.approval-policies` as blocks, and `pr-review` always as a block of `enabled` and `rounds`, each default marked `# default`. `.lunamill/config.lock` holds the same.

#### Scenario: Explain prints the file's order

- **WHEN** `lunamill config explain` runs
- **THEN** it prints `version`, `repository`, `presets`, `tickets`, `code-host`, `specs`, `commands`, `site`, `builds`, `cloud`, `plugins`, `pr-review`, `telemetry`, `merge`, and `rules`, in that order, with `cloud`, `merge.automatic`, and `merge.approval-policies` as blocks, and `pr-review` always as a block of `enabled` and `rounds`, each default marked `# default`. `.lunamill/config.lock` holds the same.
