## ADDED Requirements

### Requirement: A tied agent's spend on its ticket

Lunamill SHALL behave as this line says: When a session records a cost on ticket N, and agents are recorded as working for N in that session, the note's total also holds what those agents' requests cost since the session's last note on N, or since each was recorded with no such note. With the clock on no ticket, as in a batch, the total holds nothing measured by time.

#### Scenario: A tied agent's spend on its ticket

- **WHEN** a session records a cost on ticket N, and agents are recorded as working for N in that session
- **THEN** the note's total also holds what those agents' requests cost since the session's last note on N, or since each was recorded with no such note. With the clock on no ticket, as in a batch, the total holds nothing measured by time.

### Requirement: Counted once

Lunamill SHALL behave as this line says: A request made by an agent recorded as working for a ticket counts in no cost note measured by time, so it is counted once.

#### Scenario: Counted once

- **WHEN** a session records a cost measured by time
- **THEN** A request made by an agent recorded as working for a ticket counts in no cost note measured by time, so it is counted once.

### Requirement: The note printed in a batch

Lunamill SHALL behave as this line says: While the clock holds a batch, a cost-note command prints the note's text on a line of its own after `posted`, as `This session has used $0.31 of the subscription ($10.42 at API list prices) on #52 so far.` When no cost was posted, it prints what it prints today.

#### Scenario: The note printed in a batch

- **WHEN** the clock holds a batch
- **THEN** a cost-note command prints the note's text on a line of its own after `posted`, as `This session has used $0.31 of the subscription ($10.42 at API list prices) on #52 so far.` When no cost was posted, it prints what it prints today.

## MODIFIED Requirements

### Requirement: A cost note is a running total

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A cost note is a running total

- **WHEN** a session records a cost on a ticket
- **THEN** the note's total is the session's newest total already recorded on that ticket plus what it spent since its clock started, less what "Counted once" leaves out and with what "A tied agent's spend on its ticket" adds, the clock restarts only after the note is posted, and the note reads `This session has used DOLLARS on REF so far.`, DOLLARS as the note writes it today; on GitHub its marker is `<!-- cost-total: AMOUNT session=ID -->`. A second note with the same total changes no Cost.
