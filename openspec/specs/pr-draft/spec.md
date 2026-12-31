# pr-draft Specification

## Purpose

How `lunamill pr` records that a session left its pull request a draft for its owner to mark ready, so the ticket shows "Waiting on you". The mark is the hidden comment `factory: owner-marks-ready` in the pull request's description, whole as `OWNER_MARK` in `src/lib/work-status.mts` has it.

## Requirements

### Requirement: Opening a draft left for its owner

Lunamill SHALL behave as this line says: When `lunamill pr open` is given `--draft`, it opens a draft whose description is the body file's text with its trailing blank space removed, then an empty line, then the mark on a line of its own. It prints the pull request's number alone and exits 0, and everything else is as without `--draft`.

#### Scenario: Opening a draft left for its owner

- **WHEN** `lunamill pr open` is given `--draft`
- **THEN** it opens a draft whose description is the body file's text with its trailing blank space removed, then an empty line, then the mark on a line of its own. It prints the pull request's number alone and exits 0, and everything else is as without `--draft`.

### Requirement: Opening without --draft

Lunamill SHALL behave as this line says: When `lunamill pr open` is not given `--draft`, the description is the body file's text as it is, with no mark added.

#### Scenario: Opening without --draft

- **WHEN** `lunamill pr open` is not given `--draft`
- **THEN** the description is the body file's text as it is, with no mark added.

### Requirement: Ready and draft together

Lunamill SHALL behave as this line says: When `lunamill pr open` is given both `--ready` and `--draft`, it opens nothing, prints `lunamill pr open takes --ready or --draft, not both.`, and exits 1.

#### Scenario: Ready and draft together

- **WHEN** `lunamill pr open` is given both `--ready` and `--draft`
- **THEN** it opens nothing, prints `lunamill pr open takes --ready or --draft, not both.`, and exits 1.

### Requirement: Leaving an open draft for its owner

Lunamill SHALL behave as this line says: When `lunamill pr draft N` names an open draft whose description has no mark, it adds the mark as line 1 writes it, after everything the description holds, and keeps the rest. It prints `#N stays a draft for its owner to mark ready.` and exits 0.

#### Scenario: Leaving an open draft for its owner

- **WHEN** `lunamill pr draft N` names an open draft whose description has no mark
- **THEN** it adds the mark as line 1 writes it, after everything the description holds, and keeps the rest. It prints `#N stays a draft for its owner to mark ready.` and exits 0.

### Requirement: A draft already left

Lunamill SHALL behave as this line says: When `lunamill pr draft N` names an open draft whose description has the mark, it writes nothing to the pull request, prints the same line, and exits 0.

#### Scenario: A draft already left

- **WHEN** `lunamill pr draft N` names an open draft whose description has the mark
- **THEN** it writes nothing to the pull request, prints the same line, and exits 0.

### Requirement: A mark written over

Lunamill SHALL behave as this line says: When `lunamill pr draft N` has written the mark, it reads the description again, and where the mark is gone it writes it once more onto the description it then read.

#### Scenario: A mark written over

- **WHEN** `lunamill pr draft N` has written the mark
- **THEN** it reads the description again, and where the mark is gone it writes it once more onto the description it then read.

### Requirement: One already ready for review

Lunamill SHALL behave as this line says: When `lunamill pr draft N` names an open pull request that is not a draft, it changes nothing, prints `#N is ready for review already, so it is not left for its owner.`, and exits 1.

#### Scenario: One already ready for review

- **WHEN** `lunamill pr draft N` names an open pull request that is not a draft
- **THEN** it changes nothing, prints `#N is ready for review already, so it is not left for its owner.`, and exits 1.

### Requirement: One merged or closed

Lunamill SHALL behave as this line says: When `lunamill pr draft N` names a merged pull request, it changes nothing, prints `#N is merged.`, and exits 1. For one closed without a merge it prints `#N is closed.`

#### Scenario: One merged or closed

- **WHEN** `lunamill pr draft N` names a merged pull request
- **THEN** it changes nothing, prints `#N is merged.`, and exits 1. For one closed without a merge it prints `#N is closed.`

### Requirement: No number, or no pull request

Lunamill SHALL behave as this line says: When `lunamill pr draft` is given no number, it prints the usage of `lunamill pr`, which names `draft N`, and exits 1. When N is no pull request, it prints the code host's error and exits 1.

#### Scenario: No number, or no pull request

- **WHEN** `lunamill pr draft` is given no number
- **THEN** it prints the usage of `lunamill pr`, which names `draft N`, and exits 1. When N is no pull request, it prints the code host's error and exits 1.

### Requirement: In a session in the cloud

Lunamill SHALL behave as this line says: When a session in the cloud runs `lunamill pr draft N`, it prints `✗ Can't ask for this. lunamill pr draft N: a session can't ask for this`, exits 1, and asks Publish for nothing. `lunamill pr open --draft` there is what it is today.

#### Scenario: In a session in the cloud

- **WHEN** a session in the cloud runs `lunamill pr draft N`
- **THEN** it prints `✗ Can't ask for this. lunamill pr draft N: a session can't ask for this`, exits 1, and asks Publish for nothing. `lunamill pr open --draft` there is what it is today.

### Requirement: Marking ready leaves the mark

Lunamill SHALL behave as this line says: When `lunamill pr ready N` marks ready a pull request whose description has the mark, it leaves the description as it is.

#### Scenario: Marking ready leaves the mark

- **WHEN** `lunamill pr ready N` marks ready a pull request whose description has the mark
- **THEN** it leaves the description as it is.

### Requirement: The ticket waits on you

Lunamill SHALL behave as this line says: When every open pull request that closes a ticket is a draft whose description has the mark, the ticket is In review with "Waiting on you" as its Session and an empty Runs in, in `lunamill status` and in what the board sync writes.

#### Scenario: The ticket waits on you

- **WHEN** every open pull request that closes a ticket is a draft whose description has the mark
- **THEN** the ticket is In review with "Waiting on you" as its Session and an empty Runs in, in `lunamill status` and in what the board sync writes.

### Requirement: While a session watches it

Lunamill SHALL behave as this line says: When such a draft's description also has a watch mark under an hour old, the ticket's Session is still "Waiting on you", and its pull request's line in `lunamill status` ends ` · a session is watching it`.

#### Scenario: While a session watches it

- **WHEN** such a draft's description also has a watch mark under an hour old
- **THEN** the ticket's Session is still "Waiting on you", and its pull request's line in `lunamill status` ends ` · a session is watching it`.
