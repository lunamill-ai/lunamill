## ADDED Requirements

### Requirement: The page on hosting the poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The page on hosting the poller

- **WHEN** a reader opens `docs/cloud/hosting-the-poller.md`
- **THEN** it is the page "7. The docs page" in issue #212 gives, with the image's version current, and every link to its old heading "Hosting the poller: `own-server`" goes to "For one repository" or "On a host that builds its own image".

### Requirement: The section on a key for a poller you host

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The section on a key for a poller you host

- **WHEN** a reader opens `docs/integrations/github-organizations.md`
- **THEN** "Tokens and secrets" holds the section "8." in issue #212 gives.

### Requirement: The other pages on the hosted poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The other pages on the hosted poller

- **WHEN** a reader opens a page "5. The docs pages that change" in issue #212 names
- **THEN** it says what that list gives for it, and no page says a poller you host serves one repository only, or names `LUNAMILL_REPOSITORY`.
