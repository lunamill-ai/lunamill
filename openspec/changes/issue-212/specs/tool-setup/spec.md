## ADDED Requirements

### Requirement: Doctor and remove under an organization's hosted poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Doctor and remove under an organization's hosted poller

- **WHEN** `builds.trigger` is `own-server` and the repository follows its organization's preset
- **THEN** `lunamill doctor` prints no line about `lunamill-poller.yml`, and `lunamill remove`'s list of what is left by hand has no "The poller you host".

### Requirement: Init under an organization's preset

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Init under an organization's preset

- **WHEN** `lunamill init` runs in a repository that follows its organization's preset, and that preset sets `builds.trigger`
- **THEN** it does not ask "Where does the poller run?". When the preset sets none, it asks as today, and choosing the server writes `builds.trigger: own-server`. Either way "Left to do" has no step about hosting a poller.

## MODIFIED Requirements

### Requirement: Where the poller runs

Lunamill SHALL behave as this line says: When the part "Builds that start when you move a card to Ready" is chosen, and the repository does not follow an organization's preset that sets `builds.trigger`, `init` asks "Where does the poller run?", with "A schedule on GitHub Actions, every 5 minutes, nothing to host" first and "A server you host, within a minute" second, and writes `builds.trigger` as `github-action` or `own-server`.

#### Scenario: Where the poller runs

- **WHEN** the part "Builds that start when you move a card to Ready" is chosen, and the repository does not follow an organization's preset that sets `builds.trigger`
- **THEN** `init` asks "Where does the poller run?", with "A schedule on GitHub Actions, every 5 minutes, nothing to host" first and "A server you host, within a minute" second, and writes `builds.trigger` as `github-action` or `own-server`.

### Requirement: The hosted poller is left by hand

Lunamill SHALL behave as this line says: When `builds.trigger` is `own-server` and the repository does not follow its organization's preset, `lunamill remove`'s list of what is left by hand includes "The poller you host".

#### Scenario: The hosted poller is left by hand

- **WHEN** `builds.trigger` is `own-server` and the repository does not follow its organization's preset
- **THEN** `lunamill remove`'s list of what is left by hand includes "The poller you host".
