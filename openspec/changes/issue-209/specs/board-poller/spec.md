## ADDED Requirements

### Requirement: A hosted poller over a preset's interval

Lunamill SHALL behave as this line says: When a repository sets `builds.trigger: own-server` over a preset with `builds.poll-minutes`, the poller it hosts polls from the lock `lunamill sync` writes.

#### Scenario: A hosted poller over a preset's interval

- **WHEN** a repository sets `builds.trigger: own-server` over a preset with `builds.poll-minutes`
- **THEN** the poller it hosts polls from the lock `lunamill sync` writes.
