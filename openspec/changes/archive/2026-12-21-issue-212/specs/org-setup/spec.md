## ADDED Requirements

### Requirement: Where the organization's poller runs

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Where the organization's poller runs

- **WHEN** `lunamill init --org ADDRESS` will write the preset
- **THEN** it asks `Where does the organization's poller run?` before any question about the interval, with `A schedule on GitHub Actions, nothing to host. A build starts at the next run, which is often late` first, which Enter gives, and `A server you host. A build starts within a minute` second. It asks how often the poller reads the board only when the schedule is chosen and `lunamill-config` will be private.

### Requirement: The files for a server you host

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The files for a server you host

- **WHEN** the server is chosen
- **THEN** the preset holds `builds.trigger: own-server` and no `builds.poll-minutes`, and `.github/workflows/lunamill-poller.yml` holds the updates' `cron` line and none for the poller.

### Requirement: The step for a server you host

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The step for a server you host

- **WHEN** the server is chosen and every step is done
- **THEN** it prints `Left to do:` after the developers' steps, with this step, VERSION being the installed Lunamill's version, ID the App's client ID, and ADDRESS the App's settings page, `https://github.com/organizations/ORG/settings/apps/SLUG` on GitHub:

  ```text
  Run the poller's image, ghcr.io/lunamill-ai/lunamill-poller:VERSION, where you host it, with:
         LUNAMILL_SERVES=ORG
         LUNAMILL_APP_CLIENT_ID=ID
         LUNAMILL_APP_PRIVATE_KEY=a new private key, which you generate on the App's page:
         ADDRESS
       It reads the rest from lunamill-preset.yaml in ORG/lunamill-config.
  ```

### Requirement: No question where a preset is

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: No question where a preset is

- **WHEN** `lunamill-config` already holds a preset
- **THEN** it asks neither question and prints no such step.

## MODIFIED Requirements

### Requirement: The questions it asks

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The questions it asks

- **WHEN** `lunamill init --org ADDRESS` asks its questions
- **THEN** It asks which board: a new one first, then each of ORG's Projects. When it will write the preset, because `lunamill-config` does not exist or holds no `lunamill-preset.yaml`, it then prints `Every repository that follows the preset names its branches this way, unless its own config says otherwise.` and `{user} is the developer's account in a build on their machine, and the app's name in a build in the cloud.`, and asks `How should a build name its branch? Use {ticket}, and {user} for the GitHub account:` with `{ticket}` as the answer Enter gives, after the questions about an existing board's columns and before what pays for sessions in the cloud. It asks what pays for sessions in the cloud, as the coding agent's own setup step does today. When it will write the preset, it asks "Where does the organization's poller run?". When a schedule is chosen and `lunamill-config` will be private, it asks how often the poller reads the board, with today's intervals and 30 first.

### Requirement: The lunamill-config repository

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The lunamill-config repository

- **WHEN** `lunamill init --org ADDRESS` comes to `ORG/lunamill-config`
- **THEN** It creates `ORG/lunamill-config` with the three files "What `lunamill init --org` creates" shows: private, or public on GitHub Free. The preset holds the board's number, the column chosen for each of the six states, a `code-host` block between `tickets` and `pr-review`, with `type`, the code host ADDRESS names, and `branch-name`, the answer in double quotes, `pr-review`, `builds.trigger: github-action`, and `builds.poll-minutes` when it is not 5. With a server chosen, "The files for a server you host" says what differs. With no interval asked, that is 5 and the cron is `*/5 * * * *`. The workflow file names the installed Lunamill's version. In a repository of that name that already exists, a file that is there is left as it is, and one that is missing is written.
