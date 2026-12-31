## ADDED Requirements

### Requirement: The status page on a draft left for you

Lunamill SHALL behave as this line says: `docs/workflow/status.md`, under **Waiting on you**, says a session left its pull request a draft for you to mark ready, that the line under such a ticket says `draft`, and that for the others the ticket's last comment says which. It no longer says only a build in the cloud leaves one.

#### Scenario: The status page on a draft left for you

- **WHEN** a reader opens `docs/workflow/status.md`
- **THEN** `docs/workflow/status.md`, under **Waiting on you**, says a session left its pull request a draft for you to mark ready, that the line under such a ticket says `draft`, and that for the others the ticket's last comment says which. It no longer says only a build in the cloud leaves one.

### Requirement: The rows for pr draft and pr open

Lunamill SHALL behave as this line says: `docs/reference/cli-internal.md`, under "Pull requests", has a row for `lunamill pr draft N` right after the row for `lunamill pr ready N`, which says it leaves a draft for its owner to mark ready, so its ticket shows "Waiting on you". Its row for `lunamill pr open` says `--draft` leaves the pull request for its owner to mark ready.

#### Scenario: The rows for pr draft and pr open

- **WHEN** a reader opens `docs/reference/cli-internal.md`
- **THEN** `docs/reference/cli-internal.md`, under "Pull requests", has a row for `lunamill pr draft N` right after the row for `lunamill pr ready N`, which says it leaves a draft for its owner to mark ready, so its ticket shows "Waiting on you". Its row for `lunamill pr open` says `--draft` leaves the pull request for its owner to mark ready.
