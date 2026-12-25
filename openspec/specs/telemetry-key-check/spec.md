# telemetry-key-check Specification

## Purpose

What `lunamill doctor` says about the telemetry key in GitHub Actions, on a machine signed in to lunamill.ai.

## Requirements

### Requirement: No telemetry key in GitHub Actions

Lunamill SHALL behave as this line says: When a machine is signed in to lunamill.ai, its sign-in can list the repository's Actions secrets, and neither the repository nor an organization that shares its secrets with it has `LUNAMILL_TELEMETRY_TOKEN`, and the repository's config does not turn telemetry off, `lunamill doctor` prints `? No telemetry key in GitHub Actions: a merge nobody watches is not sent. Run lunamill init, or lunamill init --org for an organization.` The line does not change doctor's exit code.

#### Scenario: No telemetry key in GitHub Actions

- **WHEN** a machine is signed in to lunamill.ai, its sign-in can list the repository's Actions secrets, and neither the repository nor an organization that shares its secrets with it has `LUNAMILL_TELEMETRY_TOKEN`, and the repository's config does not turn telemetry off
- **THEN** `lunamill doctor` prints `? No telemetry key in GitHub Actions: a merge nobody watches is not sent. Run lunamill init, or lunamill init --org for an organization.` The line does not change doctor's exit code.

### Requirement: A telemetry key in GitHub Actions

Lunamill SHALL behave as this line says: When one of them has it, and the repository's config does not turn telemetry off, `lunamill doctor` prints `✓ Telemetry key in GitHub Actions`.

#### Scenario: A telemetry key in GitHub Actions

- **WHEN** one of them has it, and the repository's config does not turn telemetry off
- **THEN** `lunamill doctor` prints `✓ Telemetry key in GitHub Actions`.

### Requirement: No line without a sign-in

Lunamill SHALL behave as this line says: When the machine is not signed in, or its sign-in cannot list the secrets, `lunamill doctor` prints neither line.

#### Scenario: No line without a sign-in

- **WHEN** the machine is not signed in, or its sign-in cannot list the secrets
- **THEN** `lunamill doctor` prints neither line.

### Requirement: No line where the repository turns telemetry off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No line where the repository turns telemetry off

- **WHEN** `lunamill doctor` runs in a repository whose config has telemetry off
- **THEN** it prints neither `✓ Telemetry key in GitHub Actions` nor `? No telemetry key in GitHub Actions: …`, whatever the machine's sign-in and the secrets.
