## ADDED Requirements

### Requirement: The docs on signed update commits

Lunamill SHALL behave as this line says: When a reader opens `docs/integrations/github.md`, "Signed commits on Lunamill's updates" says that in an organization there is nothing to set up, since the App makes each update's commit on GitHub, which signs it, and that on a personal account an update is unsigned without a key, and a rule that requires signed commits then blocks it, and no page says an organization's App can't sign.

#### Scenario: The docs on signed update commits

- **WHEN** a reader opens `docs/integrations/github.md`
- **THEN** "Signed commits on Lunamill's updates" says that in an organization there is nothing to set up, since the App makes each update's commit on GitHub, which signs it, and that on a personal account an update is unsigned without a key, and a rule that requires signed commits then blocks it, and no page says an organization's App can't sign.

### Requirement: The updating and organization pages on signed commits

Lunamill SHALL behave as this line says: When a reader opens `docs/maintain/updating.md`, "When something goes wrong" has a row for an update's pull request that can't merge because its commits must have verified signatures, and `docs/integrations/github-organizations.md` says an update's commit is signed by GitHub.

#### Scenario: The updating and organization pages on signed commits

- **WHEN** a reader opens `docs/maintain/updating.md`
- **THEN** "When something goes wrong" has a row for an update's pull request that can't merge because its commits must have verified signatures, and `docs/integrations/github-organizations.md` says an update's commit is signed by GitHub.
