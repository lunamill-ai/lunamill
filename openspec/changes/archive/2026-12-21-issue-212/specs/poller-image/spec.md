## MODIFIED Requirements

### Requirement: The image runs the poller

Lunamill SHALL behave as this line says: When the image runs with `LUNAMILL_SERVES` and either the App's two variables or `LUNAMILL_BOARD_TOKEN`, it runs that version's hosted poller.

#### Scenario: The image runs the poller

- **WHEN** the image runs with `LUNAMILL_SERVES` and either the App's two variables or `LUNAMILL_BOARD_TOKEN`
- **THEN** it runs that version's hosted poller.

### Requirement: The poller's image

Lunamill SHALL behave as this line says: When a release publishes the poller's image, it is `ghcr.io/lunamill-ai/lunamill-poller:VERSION` and `:latest`, and the poller reads `LUNAMILL_SERVES`, and `LUNAMILL_APP_CLIENT_ID` and `LUNAMILL_APP_PRIVATE_KEY` or `LUNAMILL_BOARD_TOKEN`.

#### Scenario: The poller's image

- **WHEN** a release publishes the poller's image
- **THEN** it is `ghcr.io/lunamill-ai/lunamill-poller:VERSION` and `:latest`, and the poller reads `LUNAMILL_SERVES`, and `LUNAMILL_APP_CLIENT_ID` and `LUNAMILL_APP_PRIVATE_KEY` or `LUNAMILL_BOARD_TOKEN`.
