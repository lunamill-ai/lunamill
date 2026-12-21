## ADDED Requirements

### Requirement: None for a command

Lunamill SHALL behave as this line says: When a key under `commands` other than `ignore` is `none`, it runs nothing, `commands.relock` included, and nothing runs a command named `none`.

#### Scenario: None for a command

- **WHEN** a key under `commands` other than `ignore` is `none`
- **THEN** it runs nothing, `commands.relock` included, and nothing runs a command named `none`.

### Requirement: None for the spec check

Lunamill SHALL behave as this line says: When `specs.check` is `none`, the spec tool's own check runs.

#### Scenario: None for the spec check

- **WHEN** `specs.check` is `none`
- **THEN** the spec tool's own check runs.

### Requirement: None for the site

Lunamill SHALL behave as this line says: When `site` or `site.design-guide` is `none`, it is off.

#### Scenario: None for the site

- **WHEN** `site` or `site.design-guide` is `none`
- **THEN** it is off.

### Requirement: None for a single plugin

Lunamill SHALL behave as this line says: When `plugins.refine.mockups` is `none`, there is no mockups plugin. When `plugins.refine.refiner` or `plugins.test.prover` is `none`, Lunamill's own is used.

#### Scenario: None for a single plugin

- **WHEN** `plugins.refine.mockups` is `none`
- **THEN** there is no mockups plugin. When `plugins.refine.refiner` or `plugins.test.prover` is `none`, Lunamill's own is used.

### Requirement: None with no preset

Lunamill SHALL behave as this line says: When a setting is `none` that "None for a list of plugins" or "None for a list of values" in `presets`, or one of the requirements above, names and no preset sets it, it is accepted and means the same.

#### Scenario: None with no preset

- **WHEN** a setting is `none` that "None for a list of plugins" or "None for a list of values" in `presets`, or one of the requirements above, names and no preset sets it
- **THEN** it is accepted and means the same.
