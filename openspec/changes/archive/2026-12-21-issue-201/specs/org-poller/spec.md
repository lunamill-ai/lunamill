## ADDED Requirements

### Requirement: The poller's update is made on GitHub

Lunamill SHALL behave as this line says: When `poller.yml`'s update job runs, its step gives `lunamill update --pull-requests` the App's slug as `LUNAMILL_APP_SLUG`, so the commit of the pull request that raises `lunamill-poller.yml` is made on GitHub as the `updates` requirements from "The App's commit is made on GitHub" to "What a commit made on GitHub prints" say.

#### Scenario: The poller's update is made on GitHub

- **WHEN** `poller.yml`'s update job runs
- **THEN** its step gives `lunamill update --pull-requests` the App's slug as `LUNAMILL_APP_SLUG`, so the commit of the pull request that raises `lunamill-poller.yml` is made on GitHub as the `updates` requirements from "The App's commit is made on GitHub" to "What a commit made on GitHub prints" say.
