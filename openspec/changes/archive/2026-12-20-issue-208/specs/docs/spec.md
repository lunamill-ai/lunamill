## ADDED Requirements

### Requirement: The refine page and several tickets

Lunamill SHALL behave as this line says: `docs/workflow/refine.md` has the section "Several tickets at once", as `## Proposed docs` gives it.

#### Scenario: The refine page and several tickets

- **WHEN** `docs/workflow/refine.md` is read
- **THEN** `docs/workflow/refine.md` has the section "Several tickets at once", as `## Proposed docs` gives it.

### Requirement: The reference pages and several tickets

Lunamill SHALL behave as this line says: `docs/reference/cli-internal.md` has a row for `lunamill ticket next COUNT`, and its `lunamill ticket refining` row says it takes several keys. `docs/reference/skills.md` lists `lunamill-ticket-reader` among the built-in agents.

#### Scenario: The reference pages and several tickets

- **WHEN** `docs/reference/cli-internal.md` and `docs/reference/skills.md` are read
- **THEN** `docs/reference/cli-internal.md` has a row for `lunamill ticket next COUNT`, and its `lunamill ticket refining` row says it takes several keys. `docs/reference/skills.md` lists `lunamill-ticket-reader` among the built-in agents.
