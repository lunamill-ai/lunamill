# cloud-usage-key Specification

## Purpose

How `lunamill init --org`, and `lunamill init` on a personal account, offer the usage of builds in the cloud on a machine that sends its own, get a key of the run's own from lunamill.ai, and store it as the `LUNAMILL_TELEMETRY_TOKEN` secret.

## Requirements

### Requirement: The question in init --org

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The question in init --org

- **WHEN** `lunamill init --org ADDRESS` runs on a machine whose telemetry is on, as `lunamill telemetry status` reports "On", and ORG stores no `LUNAMILL_TELEMETRY_TOKEN`, and the organization's preset does not turn telemetry off
- **THEN** it asks `Send the usage of builds in the cloud to lunamill.ai, as this machine sends its own? Each session's models, tokens, cost, and outcome, by repository and ticket, never code or prompts. Press Enter for yes:` after the poller's question and before the plan, and Enter answers yes.

### Requirement: The usage row in the plan

Lunamill SHALL behave as this line says: When that question was answered yes, the plan has the row `usage` reading `Get a key from lunamill.ai, confirmed in your browser, and store it as LUNAMILL_TELEMETRY_TOKEN for ORG`, after the `secrets` row.

#### Scenario: The usage row in the plan

- **WHEN** that question was answered yes
- **THEN** the plan has the row `usage` reading `Get a key from lunamill.ai, confirmed in your browser, and store it as LUNAMILL_TELEMETRY_TOKEN for ORG`, after the `secrets` row.

### Requirement: The question in a personal repository

Lunamill SHALL behave as this line says: When `lunamill init` runs in a repository on a personal account, with builds in the cloud or the review among the parts on after this run, on a machine whose telemetry is on, the repository has no `LUNAMILL_TELEMETRY_TOKEN`, and its config in effect does not turn telemetry off, it asks the same question before "Go ahead?", and on yes the plan's `secrets` row names `LUNAMILL_TELEMETRY_TOKEN`.

#### Scenario: The question in a personal repository

- **WHEN** `lunamill init` runs in a repository on a personal account, with builds in the cloud or the review among the parts on after this run, on a machine whose telemetry is on, the repository has no `LUNAMILL_TELEMETRY_TOKEN`, and its config in effect does not turn telemetry off
- **THEN** it asks the same question before "Go ahead?", and on yes the plan's `secrets` row names `LUNAMILL_TELEMETRY_TOKEN`.

### Requirement: No question with telemetry off or in an organization's repository

Lunamill SHALL behave as this line says: When the machine's telemetry is not on, because it holds no key or `DO_NOT_TRACK` or `LUNAMILL_TELEMETRY` turns it off, or when `lunamill init` runs in an organization's repository, neither command asks or prints anything about usage, and each prints what it prints today.

#### Scenario: No question with telemetry off or in an organization's repository

- **WHEN** the machine's telemetry is not on, because it holds no key or `DO_NOT_TRACK` or `LUNAMILL_TELEMETRY` turns it off, or when `lunamill init` runs in an organization's repository
- **THEN** neither command asks or prints anything about usage, and each prints what it prints today.

### Requirement: The browser step

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The browser step

- **WHEN** the person goes ahead after answering yes
- **THEN** `init` starts the device flow `lunamill login` uses, naming the key `GitHub Actions: ORG` for `init --org` or `GitHub Actions: OWNER/REPO` for `init`. It opens the activation address in the browser and prints `Usage of builds in the cloud. Your browser should open this address. If it does not, open it yourself:`, then the address indented five spaces, then `   Confirm the code CODE. Waiting up to M minutes.`, with M the code's expiry in minutes. In `init --org` this comes after the coding agent's token step and before the secrets are stored.

### Requirement: A confirmed code

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A confirmed code

- **WHEN** the code is confirmed
- **THEN** `init` stores the key it was given as `LUNAMILL_TELEMETRY_TOKEN`, for ORG, readable by every repository as the Claude token is, or for the repository. It prints `✓ Confirmed by LOGIN. Cloud builds in WHERE report to LOGIN's workspace.`, or `✓ Confirmed. Cloud builds in WHERE report to your workspace.` when lunamill.ai names no login, with WHERE being ORG or OWNER/REPO. `init --org`'s `✓ Stored N secrets and 1 variable for ORG.` counts it.

### Requirement: Nothing kept on the machine

Lunamill SHALL behave as this line says: When `init` stores the key, it writes nothing to the machine's credentials file, and the secret is the key the device flow gave, never the machine's own key.

#### Scenario: Nothing kept on the machine

- **WHEN** `init` stores the key
- **THEN** it writes nothing to the machine's credentials file, and the secret is the key the device flow gave, never the machine's own key.

### Requirement: An expired code

Lunamill SHALL behave as this line says: When the code expires before it is confirmed, `init` stores nothing for it, prints `✗ The code expired before it was confirmed, so nothing is stored for it. To try again, run COMMAND`, with COMMAND `lunamill init --org ADDRESS` or `lunamill init`, and carries on.

#### Scenario: An expired code

- **WHEN** the code expires before it is confirmed
- **THEN** `init` stores nothing for it, prints `✗ The code expired before it was confirmed, so nothing is stored for it. To try again, run COMMAND`, with COMMAND `lunamill init --org ADDRESS` or `lunamill init`, and carries on.

### Requirement: A refused code

Lunamill SHALL behave as this line says: When lunamill.ai refuses the code, `init` stores nothing for it, prints `✗ MESSAGE, so nothing is stored for it.`, with MESSAGE lunamill.ai's own message or `lunamill.ai is not open to this account yet`, and carries on.

#### Scenario: A refused code

- **WHEN** lunamill.ai refuses the code
- **THEN** `init` stores nothing for it, prints `✗ MESSAGE, so nothing is stored for it.`, with MESSAGE lunamill.ai's own message or `lunamill.ai is not open to this account yet`, and carries on.

### Requirement: An unreachable lunamill.ai

Lunamill SHALL behave as this line says: When lunamill.ai can't be reached, or answers with an error it gives no message for, `init` stores nothing for it, prints `✗ Could not get a key from lunamill.ai: REASON, so nothing is stored for it. To try again, run COMMAND`, and carries on.

#### Scenario: An unreachable lunamill.ai

- **WHEN** lunamill.ai can't be reached, or answers with an error it gives no message for
- **THEN** `init` stores nothing for it, prints `✗ Could not get a key from lunamill.ai: REASON, so nothing is stored for it. To try again, run COMMAND`, and carries on.

### Requirement: Setup after a failed browser step

Lunamill SHALL behave as this line says: When the browser step failed in `init --org`, it still ends `✓ ORG is set up.`, and in `init` the "Left to do" list has the step `Send the usage of builds in the cloud: run lunamill init again`.

#### Scenario: Setup after a failed browser step

- **WHEN** the browser step failed in `init --org`
- **THEN** it still ends `✓ ORG is set up.`, and in `init` the "Left to do" list has the step `Send the usage of builds in the cloud: run lunamill init again`.

### Requirement: The usage row on a run again

Lunamill SHALL behave as this line says: When `lunamill init --org` runs and ORG stores `LUNAMILL_TELEMETRY_TOKEN`, on a machine whose telemetry is on, and the organization's preset does not turn telemetry off, it asks nothing about usage, and prints the row `usage` reading `on: cloud builds send their usage to lunamill.ai. To stop: gh secret delete LUNAMILL_TELEMETRY_TOKEN --org ORG`, after `✓ ORG is set up. Nothing to do.`, or before the plan when there is other work.

#### Scenario: The usage row on a run again

- **WHEN** `lunamill init --org` runs and ORG stores `LUNAMILL_TELEMETRY_TOKEN`, on a machine whose telemetry is on, and the organization's preset does not turn telemetry off
- **THEN** it asks nothing about usage, and prints the row `usage` reading `on: cloud builds send their usage to lunamill.ai. To stop: gh secret delete LUNAMILL_TELEMETRY_TOKEN --org ORG`, after `✓ ORG is set up. Nothing to do.`, or before the plan when there is other work.

### Requirement: No question when the repository has the secret

Lunamill SHALL behave as this line says: When `lunamill init` runs in a repository on a personal account that has `LUNAMILL_TELEMETRY_TOKEN`, it asks nothing about usage.

#### Scenario: No question when the repository has the secret

- **WHEN** `lunamill init` runs in a repository on a personal account that has `LUNAMILL_TELEMETRY_TOKEN`
- **THEN** it asks nothing about usage.

### Requirement: A no is asked again

Lunamill SHALL behave as this line says: When the question was answered no, nothing is requested or stored, and the next run of the same command asks it again while the secret is absent.

#### Scenario: A no is asked again

- **WHEN** the question was answered no
- **THEN** nothing is requested or stored, and the next run of the same command asks it again while the secret is absent.

### Requirement: A failed store of the secret

Lunamill SHALL behave as this line says: When storing `LUNAMILL_TELEMETRY_TOKEN` fails after the browser step gave a key, setup stops as it does for any other secret it fails to store.

#### Scenario: A failed store of the secret

- **WHEN** storing `LUNAMILL_TELEMETRY_TOKEN` fails after the browser step gave a key
- **THEN** setup stops as it does for any other secret it fails to store.

### Requirement: No question where a repository turns telemetry off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No question where a repository turns telemetry off

- **WHEN** `lunamill init` runs in a repository on a personal account whose config in effect, from `.lunamill/config.yaml` or a preset, has telemetry off
- **THEN** it asks nothing about the usage of builds in the cloud and requests no key, on a first run with a preset included.

### Requirement: No question where an organization's preset turns telemetry off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No question where an organization's preset turns telemetry off

- **WHEN** `lunamill init --org` runs and the organization's `lunamill-preset.yaml` has `telemetry: false`, or a `telemetry` block with `enabled: false`
- **THEN** it asks nothing about the usage of builds in the cloud and requests no key. With no `LUNAMILL_TELEMETRY_TOKEN` stored it prints nothing about usage.

### Requirement: The usage row where the preset turns telemetry off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The usage row where the preset turns telemetry off

- **WHEN** `lunamill init --org` runs, ORG stores `LUNAMILL_TELEMETRY_TOKEN`, the machine's telemetry is on, and the preset turns telemetry off
- **THEN** the `usage` row reads `off: lunamill-preset.yaml sets telemetry: false. The secret stays stored for repositories that set telemetry: true.` in place of the `on:` text.
