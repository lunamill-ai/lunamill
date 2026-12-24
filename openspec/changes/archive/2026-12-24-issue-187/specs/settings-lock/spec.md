## MODIFIED Requirements

### Requirement: The session-start hook on a stale lock

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The session-start hook on a stale lock

- **WHEN** the lock is stale by lines 4 to 7
- **THEN** the session-start hook prints the same message and the session starts, unless the hook fast-forwarded the main checkout at that start (worktree-session). Then it prints neither that message nor, in place of the tickets' state, the line that says the config can't be read, and the session starts. The tickets' state itself, and a credential's line in its place, print as at any start.
