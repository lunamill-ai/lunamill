## ADDED Requirements

### Requirement: Publish adds corrections

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Publish adds corrections

- **WHEN** Publish carries out what a session asked for
- **THEN** it also adds corrections, from a build or an answer, to this run's ticket or pull request alone. It adds them also when it refuses the run's commits.
