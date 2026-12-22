## ADDED Requirements

### Requirement: The hosted poller serves one repository

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The hosted poller serves one repository

- **WHEN** the hosted poller starts with `LUNAMILL_SERVES=OWNER/NAME`
- **THEN** it serves that one repository as it serves the one `LUNAMILL_REPOSITORY` names today, and logs `ready-poller started for OWNER/NAME`.

### Requirement: Nothing to serve

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Nothing to serve

- **WHEN** it starts with no `LUNAMILL_SERVES`, or one of only spaces
- **THEN** it prints `ready-poller not started: LUNAMILL_SERVES is not set. Set it to an organization, such as acme, or to one repository, such as acme/billing.` and exits 1.

### Requirement: The old name of what a poller serves

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The old name of what a poller serves

- **WHEN** it starts with no `LUNAMILL_SERVES` and `LUNAMILL_REPOSITORY` set to VALUE
- **THEN** it prints `ready-poller not started: LUNAMILL_REPOSITORY is now LUNAMILL_SERVES. Set LUNAMILL_SERVES=VALUE in its place.` instead, and exits 1. With both set, it serves what `LUNAMILL_SERVES` names and says nothing of the other.

### Requirement: A name with no slash

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A name with no slash

- **WHEN** `LUNAMILL_SERVES` is a name with no `/`
- **THEN** the poller asks the code host for `users/NAME` at start, with `LUNAMILL_BOARD_TOKEN` when it is set and with no sign-in otherwise. For a personal account it prints `ready-poller not started: NAME is a personal account. Set LUNAMILL_SERVES to one repository of it, such as NAME/shop.` and exits 1. For a name the code host does not know it prints `ready-poller not started: NAME is not an account GitHub knows. Set LUNAMILL_SERVES to an organization, such as acme, or to one repository, such as acme/billing.` and exits 1. With no answer, or any other, the poller starts and asks again at each pass, and the first such answer is its reason not to poll, in the same words after `not polling: `.

### Requirement: What the hosted poller signs in with

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: What the hosted poller signs in with

- **WHEN** `LUNAMILL_APP_CLIENT_ID` and `LUNAMILL_APP_PRIVATE_KEY` are both set to more than spaces
- **THEN** the poller signs in as that App: with a token of the App's installation on the owner `LUNAMILL_SERVES` names, for every repository of the installation, that carries read access to the organization's projects, contents, and pull requests, and write access to issues and Actions, and nothing else. Otherwise it signs in with `LUNAMILL_BOARD_TOKEN`.

### Requirement: The App's token is renewed

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The App's token is renewed

- **WHEN** a pass starts and the App's token has less than 10 minutes left, or there is none
- **THEN** the poller makes a new one first, so a poller that never restarts keeps polling past the hour.

### Requirement: Nothing to sign in with

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Nothing to sign in with

- **WHEN** neither the App's two variables nor `LUNAMILL_BOARD_TOKEN` is set
- **THEN** it logs `ready-poller started for` and its name, then its reason not to poll is `nothing to sign in with. Set LUNAMILL_APP_CLIENT_ID and LUNAMILL_APP_PRIVATE_KEY, or on a personal account LUNAMILL_BOARD_TOKEN`, which counts toward the slower retry as a missing token does today.

### Requirement: The App's key is refused

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The App's key is refused

- **WHEN** the code host answers 401 to the App's key
- **THEN** the reason not to poll is `GitHub refused the App's key`. Any other failure to make the token is logged `read failed (N in a row): REASON`, with the code host's own reason, and counts toward the slower retry.

### Requirement: No secret in the poller's log

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No secret in the poller's log

- **WHEN** the poller logs anything
- **THEN** the line holds neither the App's key nor any token.

### Requirement: A repository its organization's poller serves

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A repository its organization's poller serves

- **WHEN** a poller serves one repository that follows its organization's preset
- **THEN** by its lock on the default branch, it starts nothing, whatever the trigger, and its reason is `OWNER/NAME follows the preset in OWNER/lunamill-config, so the poller for OWNER starts its builds. To host that one, set LUNAMILL_SERVES=OWNER`. A repository that pins another owner's `lunamill-config` is polled as today. A repository follows its organization's preset when the first pin in its lock that holds a poller is `OWNER/lunamill-config`, OWNER being the repository's own owner, compared without regard to case.

## MODIFIED Requirements

### Requirement: A hosted poller over a preset's interval

Lunamill SHALL behave as this line says: When a repository that does not follow its organization's preset sets `builds.trigger: own-server` over a preset with `builds.poll-minutes`, the poller it hosts polls from the lock `lunamill sync` writes.

#### Scenario: A hosted poller over a preset's interval

- **WHEN** a repository that does not follow its organization's preset sets `builds.trigger: own-server` over a preset with `builds.poll-minutes`
- **THEN** the poller it hosts polls from the lock `lunamill sync` writes.

### Requirement: Init prints the poller's two variables

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Init prints the poller's two variables

- **WHEN** `lunamill init` ends a run with builds from the board on and `builds.trigger: own-server`
- **THEN** the poller's step under "Left to do" lists `LUNAMILL_SERVES=OWNER/NAME` and `LUNAMILL_BOARD_TOKEN=the access token you just made`, and no other variable. Where the organization's App reaches the repository, so `init` asks for no access token, it lists these in place of `LUNAMILL_BOARD_TOKEN`, ID being the value of the organization's variable `LUNAMILL_APP_CLIENT_ID`: `LUNAMILL_APP_CLIENT_ID=ID`, `LUNAMILL_APP_PRIVATE_KEY=a new private key, which an owner of OWNER generates on the App's page, listed at:`, and under it the page of the organization's Apps, `https://github.com/organizations/OWNER/settings/apps` on GitHub. Then comes the line `It reads the rest from your config once this pull request merges.` when init opened its pull request, and `It reads the rest from your config once they are on BRANCH.` when it did not.

## REMOVED Requirements

### Requirement: The hosted poller needs its token

**Reason**: "Nothing to sign in with" takes its place: a poller signs in with the App or with a token.

**Migration**: None: a poller with no token still says so, in other words.
