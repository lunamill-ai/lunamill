## REMOVED Requirements

### Requirement: What an end mark is

**Reason**: An end mark is read from the line `skill end` prints in the call's result, as "An end mark is read from its result" says, so a mark typed in another form still counts.

**Migration**: None.

## ADDED Requirements

### Requirement: An end mark is read from its result

Lunamill SHALL behave as this line says: An end mark is a `Bash` tool call whose command holds the words `skill end` and whose result holds the line `ended NAME`, however the command is written: `node bin/lunamill.js skill end NAME`, a redirect after NAME, and a line after a here-document each count. NAME is read from that line, not from the command, and a result with several such lines is a mark for each.

#### Scenario: An end mark is read from its result

- **WHEN** a `Bash` tool call whose command holds the words `skill end` has a result that holds the line `ended NAME`
- **THEN** it is an end mark for NAME, however the command is written: `node bin/lunamill.js skill end NAME`, a redirect after NAME, and a line after a here-document each count. NAME is read from that line, not from the command, and a result with several such lines is a mark for each.

### Requirement: An end mark with no result

Lunamill SHALL behave as this line says: When the call's result is not in the transcript yet, or the call's input has `run_in_background` true, the call counts from its command alone, as before, and a redirect after NAME, such as `2>&1` or `>/dev/null`, does not stop it counting. NAME is then the word after `skill end`.

#### Scenario: An end mark with no result

- **WHEN** the call's result is not in the transcript yet, or the call's input has `run_in_background` true
- **THEN** the call counts from its command alone, and a redirect after NAME, such as `2>&1` or `>/dev/null`, does not stop it counting. NAME is then the word after `skill end`.

### Requirement: A call that only prints the line

Lunamill SHALL behave as this line says: A call whose command does not hold the words `skill end` is not an end mark, whatever its result holds.

#### Scenario: A call that only prints the line

- **WHEN** a `Bash` call's command does not hold the words `skill end`
- **THEN** it is not an end mark, whatever its result holds.
