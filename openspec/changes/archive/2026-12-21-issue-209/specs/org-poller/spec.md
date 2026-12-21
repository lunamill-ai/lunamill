## ADDED Requirements

### Requirement: A repository that left the board

Lunamill SHALL behave as this line says: When a repository's own config sets `tickets.board: none` or `tickets.columns.ready: none` and no `builds.trigger`, `lunamill poller --once --preset FILE` starts none of its tickets and logs the line "A repository that sets its own trigger" gives, with `manual`.

#### Scenario: A repository that left the board

- **WHEN** a repository's own config sets `tickets.board: none` or `tickets.columns.ready: none` and no `builds.trigger`
- **THEN** `lunamill poller --once --preset FILE` starts none of its tickets and logs the line "A repository that sets its own trigger" gives, with `manual`.
