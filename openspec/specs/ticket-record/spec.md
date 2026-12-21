# ticket-record Specification

## Purpose

What Lunamill records on a ticket, such as claims, starts, and costs, kept and read back through the ticket adapter, and how a ticket's Cost adds up from it.

## Requirements

### Requirement: Events go through the adapter

Lunamill SHALL behave as this line says: When Lunamill records a claim, a refinement start, a wait, a refined mark, a build start, a release, a clear, a partial build, a cost, or a reviewer run on a ticket, it does so through the adapter as an event, and reads every such event back through the adapter. No code outside `src/tickets/` parses a `work-status`, `cost`, or `reviewer-run` marker out of a ticket comment's body; pull request comments, which are the code host's, are read as today.

#### Scenario: Events go through the adapter

- **WHEN** Lunamill records a claim, a refinement start, a wait, a refined mark, a build start, a release, a clear, a partial build, a cost, or a reviewer run on a ticket
- **THEN** it does so through the adapter as an event, and reads every such event back through the adapter. No code outside `src/tickets/` parses a `work-status`, `cost`, or `reviewer-run` marker out of a ticket comment's body; pull request comments, which are the code host's, are read as today.

### Requirement: GitHub keeps today's comments

Lunamill SHALL behave as this line says: When GitHub's adapter records an event, it posts the comment Lunamill posts today for it, and reads back today's comments, old ones included, as events.

#### Scenario: GitHub keeps today's comments

- **WHEN** GitHub's adapter records an event
- **THEN** it posts the comment Lunamill posts today for it, and reads back today's comments, old ones included, as events.

### Requirement: The record apart from comments

Lunamill SHALL behave as this line says: When the in-memory adapter records an event, it keeps it apart from the comments, and comments only for an event a person must read: refinement's questions, a stop that waits on someone, and the closing note.

#### Scenario: The record apart from comments

- **WHEN** the in-memory adapter records an event
- **THEN** it keeps it apart from the comments, and comments only for an event a person must read: refinement's questions, a stop that waits on someone, and the closing note.

### Requirement: A cost note is a running total

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A cost note is a running total

- **WHEN** a session records a cost on a ticket
- **THEN** the note's total is the session's newest total already recorded on that ticket plus what it spent since its clock started, less what "Counted once" leaves out and with what "A tied agent's spend on its ticket" adds, the clock restarts only after the note is posted, and the note reads `This session has used DOLLARS on REF so far.`, DOLLARS as the note writes it today; on GitHub its marker is `<!-- cost-total: AMOUNT session=ID -->`. A second note with the same total changes no Cost.

### Requirement: A ticket's Cost from the totals

Lunamill SHALL behave as this line says: When the sync works out a ticket's Cost, it takes, for each session, its newest total on the ticket, adds them, and adds every `cost:` marker on the ticket and the pull requests that build it, as today.

#### Scenario: A ticket's Cost from the totals

- **WHEN** the sync works out a ticket's Cost
- **THEN** it takes, for each session, its newest total on the ticket, adds them, and adds every `cost:` marker on the ticket and the pull requests that build it, as today.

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
