## MODIFIED Requirements

### Requirement: What is left by hand, by tool

Lunamill SHALL behave as this line says: When `lunamill remove` lists what is left by hand, it prints each tool's lines under the tool's label, indented two spaces, in the order code host, ticket system, runner, and coding agent, then `Usage reporting`, then `Then`, holding the line to commit; a tool with no lines has no heading, and the steps are numbered straight through the groups.

#### Scenario: What is left by hand, by tool

- **WHEN** `lunamill remove` lists what is left by hand
- **THEN** it prints each tool's lines under the tool's label, indented two spaces, in the order code host, ticket system, runner, and coding agent, then `Usage reporting`, then `Then`, holding the line to commit; a tool with no lines has no heading, and the steps are numbered straight through the groups.

## ADDED Requirements

### Requirement: Usage reporting's leftovers

Lunamill SHALL list the keys usage reporting sends with among what `lunamill remove` leaves by hand, and print neither.

#### Scenario: Usage reporting's leftovers

- **WHEN** `lunamill remove` lists what is left by hand
- **THEN** the `Usage reporting` group holds `Delete the secret LUNAMILL_TELEMETRY_TOKEN, and revoke its key at https://app.lunamill.ai/machines` when the repository has that secret, with ` if set` after its name when the secrets cannot be listed, and `Run lunamill logout, once no repository on this machine uses Lunamill` when this machine holds a key, ending `, if you signed in` when that cannot be told. With neither line there is no such group.
