## ADDED Requirements

### Requirement: A reader notes no correction

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A reader notes no correction

- **WHEN** a `lunamill-ticket-reader` agent runs `lunamill corrections add`
- **THEN** it is refused as any other write of its is. `lunamill corrections list` is let through.
