## ADDED Requirements

### Requirement: The App's commit is made on GitHub

Lunamill SHALL behave as this line says: When `lunamill update --pull-requests` runs with `LUNAMILL_APP_SLUG` set and not empty, it makes each update's one commit through GitHub's REST API and pushes nothing with git: the commit's parent is the default branch's newest commit, its message is the pull request's title, and the request gives no author and no committer.

#### Scenario: The App's commit is made on GitHub

- **WHEN** `lunamill update --pull-requests` runs with `LUNAMILL_APP_SLUG` set and not empty
- **THEN** it makes each update's one commit through GitHub's REST API and pushes nothing with git: the commit's parent is the default branch's newest commit, its message is the pull request's title, and the request gives no author and no committer.

### Requirement: What the App's commit holds

Lunamill SHALL behave as this line says: When that commit is made, it holds exactly what the update wrote: each new and rewritten file with its bytes unchanged, a binary file included; each file's executable bit as it is in the checkout; and no file the update deleted or moved away.

#### Scenario: What the App's commit holds

- **WHEN** that commit is made
- **THEN** it holds exactly what the update wrote: each new and rewritten file with its bytes unchanged, a binary file included; each file's executable bit as it is in the checkout; and no file the update deleted or moved away.

### Requirement: Files that differ on GitHub

Lunamill SHALL behave as this line says: When the files of the commit GitHub made differ from those written in the checkout, no branch is made or moved, no pull request is opened for that update, and it prints the line "A commit GitHub refuses" gives with the reason `its files on GitHub do not match those written here`.

#### Scenario: Files that differ on GitHub

- **WHEN** the files of the commit GitHub made differ from those written in the checkout
- **THEN** no branch is made or moved, no pull request is opened for that update, and it prints the line "A commit GitHub refuses" gives with the reason `its files on GitHub do not match those written here`.

### Requirement: A branch a failed run left

Lunamill SHALL behave as this line says: When the update's branch already exists on GitHub and no pull request ever had it, the branch is moved to the new commit, replacing what it held, and the pull request is opened.

#### Scenario: A branch a failed run left

- **WHEN** the update's branch already exists on GitHub and no pull request ever had it
- **THEN** the branch is moved to the new commit, replacing what it held, and the pull request is opened.

### Requirement: A commit GitHub refuses

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A commit GitHub refuses

- **WHEN** GitHub refuses any call that makes the commit or its branch
- **THEN** it prints `✗ The commit for TITLE could not be made: REASON`, where TITLE is the pull request's title and REASON is `GitHub answered STATUS TEXT` for an HTTP error, such as `GitHub answered 502 Bad Gateway`, with the status's standard name for TEXT when GitHub gave no text, or the error's last line otherwise. It opens no pull request for that update, makes no commit with git in its place, and exits 1 with no stack trace.

### Requirement: The other updates of a run with a refused commit

Lunamill SHALL behave as this line says: When one update's commit is refused, each pull request opened before it stays, and each update after it is still tried.

#### Scenario: The other updates of a run with a refused commit

- **WHEN** one update's commit is refused
- **THEN** each pull request opened before it stays, and each update after it is still tried.

### Requirement: A refused commit at the next run

Lunamill SHALL behave as this line says: When the next run finds an update whose commit was refused, it tries it again, since no pull request has its branch.

#### Scenario: A refused commit at the next run

- **WHEN** the next run finds an update whose commit was refused
- **THEN** it tries it again, since no pull request has its branch.

### Requirement: What a commit made on GitHub prints

Lunamill SHALL behave as this line says: When the commit is made, the run prints `✓ Opened #N, TITLE` as today, and nothing else new.

#### Scenario: What a commit made on GitHub prints

- **WHEN** the commit is made
- **THEN** the run prints `✓ Opened #N, TITLE` as today, and nothing else new.

### Requirement: A commit without the App

Lunamill SHALL behave as this line says: When `LUNAMILL_APP_SLUG` is unset or empty, `lunamill update --pull-requests` commits with git and pushes, as today.

#### Scenario: A commit without the App

- **WHEN** `LUNAMILL_APP_SLUG` is unset or empty
- **THEN** `lunamill update --pull-requests` commits with git and pushes, as today.

### Requirement: The Updates job names the App

Lunamill SHALL behave as this line says: When the Updates job runs with a token of the App's, its step gives `lunamill update --pull-requests` the App's slug as `LUNAMILL_APP_SLUG`, so each update's commit is made on GitHub: its author is the App's bot, its committer is GitHub, and GitHub shows it as Verified. With the build token the variable is empty, and the commits are named and signed as today.

#### Scenario: The Updates job names the App

- **WHEN** the Updates job runs with a token of the App's
- **THEN** its step gives `lunamill update --pull-requests` the App's slug as `LUNAMILL_APP_SLUG`, so each update's commit is made on GitHub: its author is the App's bot, its committer is GitHub, and GitHub shows it as Verified. With the build token the variable is empty, and the commits are named and signed as today.

## MODIFIED Requirements

### Requirement: The Updates job

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The Updates job

- **WHEN** the Updates job runs
- **THEN** The Updates job runs it at 01:00, 13:00, and 19:00 UTC and by hand, with a token of the App's where the App's key and `LUNAMILL_APP_CLIENT_ID` reach the run, and with the build token otherwise, and its commits are named and signed as "The Updates job names the App" says. With neither it looks for nothing, prints the line under "With a part off", and passes.
