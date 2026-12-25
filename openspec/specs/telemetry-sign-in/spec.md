# telemetry-sign-in Specification

## Purpose

What `lunamill login` and `lunamill logout` keep, drop, and revoke on a machine: the key, the moment it signed in, the events that wait, and the last send's failure.

## Requirements

### Requirement: Signing in keeps the moment

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Signing in keeps the moment

- **WHEN** `lunamill login` gets a key
- **THEN** it keeps the time it got it beside the key in the credentials file, as `signed-in`, in UTC with milliseconds, in place of any earlier one, and prints what it prints today.

### Requirement: A sign-in that fails

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A sign-in that fails

- **WHEN** `lunamill login` fails in any way it can fail today
- **THEN** an earlier key, its `signed-in`, and the events that wait stay as they were, and no key is revoked.

### Requirement: Signing in drops what waits

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Signing in drops what waits

- **WHEN** `lunamill login` gets a key while events wait to be sent
- **THEN** it drops them, so no later send sends them, and prints nothing about them.

### Requirement: Signing out drops what waits, and says how many

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Signing out drops what waits, and says how many

- **WHEN** `lunamill logout` runs on a machine that is signed in while events wait
- **THEN** it removes the key and its `signed-in`, drops the events, and prints `Signed out of api.lunamill.ai. This machine sends nothing now. Dropped 14 events that were waiting.` With one event the line ends `Dropped 1 event that was waiting.`

### Requirement: Signing out with nothing waiting

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Signing out with nothing waiting

- **WHEN** `lunamill logout` runs on a machine that is signed in and nothing waits
- **THEN** it prints `Signed out of api.lunamill.ai. This machine sends nothing now.` and nothing more.

### Requirement: Signing out when not signed in

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Signing out when not signed in

- **WHEN** `lunamill logout` runs on a machine that is not signed in
- **THEN** it prints `This machine was not signed in to api.lunamill.ai.` and drops nothing.

### Requirement: The last failure is cleared

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The last failure is cleared

- **WHEN** `lunamill login` gets a key, or `lunamill logout` signs out, after a send that failed
- **THEN** `lunamill telemetry status` shows no `Last error` or `Next try` from before it, and the next send is not held back by that failure.

### Requirement: Signing in again revokes the earlier key

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Signing in again revokes the earlier key

- **WHEN** `lunamill login` gets a key on a machine whose credentials file holds an earlier one for the same address
- **THEN** it keeps the new key and then asks lunamill.ai to revoke the earlier one. It prints what it prints today. A key in `LUNAMILL_TELEMETRY_TOKEN` is never revoked.

### Requirement: An earlier key that can't be revoked

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: An earlier key that can't be revoked

- **WHEN** the earlier key can't be revoked, because lunamill.ai can't be reached or refuses
- **THEN** `lunamill login` keeps the new key, prints what it prints today, and exits 0.
