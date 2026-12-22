## ADDED Requirements

### Requirement: Not started, with an organization's hosted poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Not started, with an organization's hosted poller

- **WHEN** `builds.trigger` is `own-server` and the repository follows its organization's preset
- **THEN** `lunamill status` flags a Ready ticket "not started, is the poller ORG hosts running?" after 5 minutes, ORG being its owner. Otherwise the flag is as today.

## MODIFIED Requirements

### Requirement: Not started, with a hosted poller

Lunamill SHALL behave as this line says: When `builds.trigger` is `own-server` and the repository does not follow its organization's preset, `lunamill status` flags it "not started, is the poller running?" after 5 minutes, as today.

#### Scenario: Not started, with a hosted poller

- **WHEN** `builds.trigger` is `own-server` and the repository does not follow its organization's preset
- **THEN** `lunamill status` flags it "not started, is the poller running?" after 5 minutes, as today.
