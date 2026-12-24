## ADDED Requirements

### Requirement: The readings that swept a session

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The readings that swept a session

- **WHEN** a sweep of a session, or its own `lunamill session-end`, finishes with everything taken
- **THEN** A session's record keeps each reading of runs that has swept it since its transcripts were last written; this one is added. A reading of runs is the version of a Lunamill run as a single file, and, for a Lunamill run from a checkout, a hash of the content of the module that reads a session's runs.

### Requirement: A session this reading has swept

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session this reading has swept

- **WHEN** a session's transcripts have not been written since it was last swept and this Lunamill's reading of runs is one its record keeps
- **THEN** the sweep leaves the session alone.

### Requirement: A session read again

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A session read again

- **WHEN** a session the sweep reads by its age, quiet for more than an hour and less than 30 days, has not been written since it was last swept and this Lunamill's reading is not one its record keeps, a record that keeps none included
- **THEN** the sweep `lunamill session-end` makes does for that session what `lunamill session-end` does, again. Each run whose end this reading moves is sent a `run.ended` at its new end, and nothing already marked taken is sent again.

### Requirement: A command's own sweep leaves it

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A command's own sweep leaves it

- **WHEN** a command other than `lunamill session-end` sweeps before its own send
- **THEN** it leaves such a session for `lunamill session-end`'s sweep.

## MODIFIED Requirements

### Requirement: The sweep

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The sweep

- **WHEN** a command of line 14 or 15, or `lunamill session-end`, is about to send
- **THEN** Before a command of line 14 or 15, or `lunamill session-end`, makes its own send, it sweeps: for every other session with a record on the machine whose transcripts' newest entry is more than an hour old and less than 30 days old, it does what `lunamill session-end` does, but as the requirements on a reading of runs leave a session alone. It removes the record of a session whose transcripts are gone or older than 30 days.
