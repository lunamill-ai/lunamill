## MODIFIED Requirements

### Requirement: Sent means taken

Lunamill SHALL behave as this line says: An event is marked taken in the record of the session whose transcripts it was read from, an event sent as a tied agent's session included, only when the app answered for its batch and did not list it as rejected. An event not marked is put in the queue again by every send while its transcript lasts, unless one with its `id` already waits there.

#### Scenario: Sent means taken

- **WHEN** the app answers for a batch
- **THEN** An event is marked taken in the record of the session whose transcripts it was read from, an event sent as a tied agent's session included, only when the app answered for its batch and did not list it as rejected. An event not marked is put in the queue again by every send while its transcript lasts, unless one with its `id` already waits there.
