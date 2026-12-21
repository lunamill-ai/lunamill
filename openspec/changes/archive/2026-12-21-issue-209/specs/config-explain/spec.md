## ADDED Requirements

### Requirement: A setting turned off is printed

Lunamill SHALL behave as this line says: When a repository turns off a setting that prints today as a comment, such as `# test-one: none (default)`, `lunamill config explain` and the lock print it as `test-one: none`, and `site` as `site: none`, marked `# over NAME` when a preset set it. A list that is off prints as `[]`, marked the same way.

#### Scenario: A setting turned off is printed

- **WHEN** a repository turns off a setting that prints today as a comment, such as `# test-one: none (default)`
- **THEN** `lunamill config explain` and the lock print it as `test-one: none`, and `site` as `site: none`, marked `# over NAME` when a preset set it. A list that is off prints as `[]`, marked the same way.

### Requirement: A trigger dropped with the board is marked

Lunamill SHALL behave as this line says: When a preset's `builds.trigger` stopped applying by "No board drops what a preset set beside it" or "No ready column drops a preset's trigger" in `presets`, its line is `trigger: manual`, marked `# default, since tickets.board is none` or `# default, since tickets.columns.ready is none`.

#### Scenario: A trigger dropped with the board is marked

- **WHEN** a preset's `builds.trigger` stopped applying by "No board drops what a preset set beside it" or "No ready column drops a preset's trigger" in `presets`
- **THEN** its line is `trigger: manual`, marked `# default, since tickets.board is none` or `# default, since tickets.columns.ready is none`.

### Requirement: A dropped value is not in effect

Lunamill SHALL behave as this line says: When a preset's value stopped applying by the first five requirements for `none` and a trigger in `presets`, from "A trigger drops a preset's interval" to "No end-to-end command over a preset's reviewer", it is not printed as in effect.

#### Scenario: A dropped value is not in effect

- **WHEN** a preset's value stopped applying by the first five requirements for `none` and a trigger in `presets`, from "A trigger drops a preset's interval" to "No end-to-end command over a preset's reviewer"
- **THEN** it is not printed as in effect.
