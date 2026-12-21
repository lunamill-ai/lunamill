# ticket-next Specification

## Purpose

Prints the next tickets to refine, from Backlog in the board's order, and those passed over since they wait on another.

## Requirements

### Requirement: The next tickets

Lunamill SHALL behave as this line says: When `lunamill ticket next COUNT` runs, it prints one line for each of the first COUNT tickets that `lunamill status` lists in Backlog and that have no open blocker, as `#51  Add a dark mode toggle`, in the order of their cards on the board, top first.

#### Scenario: The next tickets

- **WHEN** `lunamill ticket next COUNT` runs
- **THEN** it prints one line for each of the first COUNT tickets that `lunamill status` lists in Backlog and that have no open blocker, as `#51  Add a dark mode toggle`, in the order of their cards on the board, top first.

### Requirement: The order without a board place

Lunamill SHALL behave as this line says: When the repository has no board, or two cards share a place, the order is by key, lowest first.

#### Scenario: The order without a board place

- **WHEN** the repository has no board, or two cards share a place
- **THEN** the order is by key, lowest first.

### Requirement: No blockers recorded

Lunamill SHALL behave as this line says: When the ticket system records no blockers, no ticket is passed over for one.

#### Scenario: No blockers recorded

- **WHEN** the ticket system records no blockers
- **THEN** no ticket is passed over for one.

### Requirement: The tickets passed over

Lunamill SHALL behave as this line says: It reads Backlog in that order, and stops once COUNT tickets are printed or Backlog ends. Each ticket with an open blocker that it read before stopping gets one line after the tickets, naming it and each open ticket it waits on, as `Passed over: #56 waits on #53`, or `Passed over: #56 waits on #53 and #57`. So with fewer than COUNT printed, or none, every blocked ticket in Backlog is named.

#### Scenario: The tickets passed over

- **WHEN** it runs and a ticket it reads in Backlog has an open blocker
- **THEN** It reads Backlog in that order, and stops once COUNT tickets are printed or Backlog ends. Each ticket with an open blocker that it read before stopping gets one line after the tickets, naming it and each open ticket it waits on, as `Passed over: #56 waits on #53`, or `Passed over: #56 waits on #53 and #57`. So with fewer than COUNT printed, or none, every blocked ticket in Backlog is named.

### Requirement: Fewer than asked

Lunamill SHALL behave as this line says: When fewer than COUNT tickets qualify, it prints those, then `3 of 5: no other ticket in Backlog waits on nothing`, and exits 0.

#### Scenario: Fewer than asked

- **WHEN** fewer than COUNT tickets qualify
- **THEN** it prints those, then `3 of 5: no other ticket in Backlog waits on nothing`, and exits 0.

### Requirement: None qualifies

Lunamill SHALL behave as this line says: When none qualifies, it prints `No ticket in Backlog waits on nothing`, after any `Passed over:` lines, and exits 1.

#### Scenario: None qualifies

- **WHEN** none qualifies
- **THEN** it prints `No ticket in Backlog waits on nothing`, after any `Passed over:` lines, and exits 1.

### Requirement: A bad count

Lunamill SHALL behave as this line says: When COUNT is missing or is not a whole number of 1 or more, it prints the `lunamill ticket` usage and exits as a `lunamill ticket` command with bad arguments does today.

#### Scenario: A bad count

- **WHEN** COUNT is missing or is not a whole number of 1 or more
- **THEN** it prints the `lunamill ticket` usage and exits as a `lunamill ticket` command with bad arguments does today.

### Requirement: A machine's output

Lunamill SHALL behave as this line says: Its output is a machine's: it is never in color.

#### Scenario: A machine's output

- **WHEN** `lunamill ticket next COUNT` prints
- **THEN** Its output is a machine's: it is never in color.
