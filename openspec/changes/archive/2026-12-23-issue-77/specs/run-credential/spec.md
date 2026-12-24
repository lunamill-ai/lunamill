## MODIFIED Requirements

### Requirement: A session's commits under the App

Lunamill SHALL behave as this line says: When a session commits in the cloud, the commits it hands over have Claude as author and the App's bot, or the account of the person's token, as committer, and are unsigned. Under the App, those on the pull request have the App's bot as author, GitHub as committer, and Claude as co-author, and GitHub shows them as Verified. With a person's token they are pushed as handed over.

#### Scenario: A session's commits under the App

- **WHEN** a session commits in the cloud
- **THEN** the commits it hands over have Claude as author and the App's bot, or the account of the person's token, as committer, and are unsigned. Under the App, those on the pull request have the App's bot as author, GitHub as committer, and Claude as co-author, and GitHub shows them as Verified. With a person's token they are pushed as handed over.
