## ADDED Requirements

### Requirement: Leaving a draft starts the sync

Lunamill SHALL behave as this line says: When `lunamill pr draft N` exits 0, and the settings call for the sync workflow, it starts the board sync before it exits and prints nothing more. It starts it once in the repository of each ticket the description links, as closing it or as part of it, which for another repository's ticket is that repository. Where the description links no ticket, or the settings call for no sync workflow, it starts none. Lines 7 to 10 start none.

#### Scenario: Leaving a draft starts the sync

- **WHEN** `lunamill pr draft N` exits 0
- **THEN** and the settings call for the sync workflow, it starts the board sync before it exits and prints nothing more. It starts it once in the repository of each ticket the description links, as closing it or as part of it, which for another repository's ticket is that repository. Where the description links no ticket, or the settings call for no sync workflow, it starts none. Lines 7 to 10 start none.

### Requirement: Leaving a draft when the sync cannot start

Lunamill SHALL behave as this line says: When `lunamill pr draft N` cannot start the sync, it prints `? the board updates at the nightly sync: couldn't start the board sync (REASON)` after its own line and still exits 0.

#### Scenario: Leaving a draft when the sync cannot start

- **WHEN** `lunamill pr draft N` cannot start the sync
- **THEN** it prints `? the board updates at the nightly sync: couldn't start the board sync (REASON)` after its own line and still exits 0.
