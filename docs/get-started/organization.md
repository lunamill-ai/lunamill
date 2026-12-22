# Set up an organization

An owner runs one command, once, before any of the organization's
repositories turns on a feature that runs in the cloud. After it, each
developer sets a repository up with `lunamill init`, and pastes no token.

## Set an organization up, once

You need [what a repository needs](repository.md#what-you-need), but no
repository. From any folder:

```bash
lunamill init --org https://github.com/acme
```

When the command-line tool lacks a permission it needs
([GitHub organizations](../integrations/github-organizations.md#you-need)
names them), it first offers to open your browser to grant it. Then it
asks for the organization's [preset](../concepts/presets.md), the
config every repository shares, and its secrets:

- **Which board:** a new one with Lunamill's columns, or one the
  organization has. For yours, it reads the board and has your coding
  agent match its columns to Lunamill's states. You confirm, and nothing
  is guessed after that.
- **How a build names its branch:** press Enter for `{ticket}`, or type
  your teams' pattern. The answer goes in the preset, as
  [`code-host.branch-name`](../reference/config/code-host.md#code-host),
  so a developer setting up a repository is not asked.
- **What pays for [builds in the cloud](../cloud/cloud-builds.md):** a
  subscription to the coding agent, whose token it has you make, or an API
  key ([Claude Code](../integrations/claude-code.md#tokens-and-secrets)).
- **Where [the poller](../cloud/builds-from-the-board.md#the-poller)
  runs.** Press Enter for a schedule, with nothing to host: a build starts
  at the next run, which is often late. On a server you host, a build
  starts within a minute, and the command ends with the
  [image and values to run it with](../cloud/hosting-the-poller.md#for-an-organization).
- **How often a schedule reads the board,** when `lunamill-config`, the repository it creates
  for the preset, is private: each run then bills at least one minute of
  the cloud runner. Press Enter for every 30 minutes, 1,440 runs a month,
  or choose 5, 10, 15, or 60: sooner builds cost more runs.
  `lunamill-config` is private unless the organization's plan shares
  secrets only with public repositories
  ([On GitHub's Free plan](../integrations/github-organizations.md#on-githubs-free-plan)).

It lists what it will do and asks "Go ahead?", where Enter alone answers
no. After `y`:

```text
✓ Created board 12, "Lunamill".
✓ Created acme/lunamill-config.

Registering the GitHub App "Lunamill for acme". Two steps, both in your browser.

1. Create the app. Your browser should open this address. If it does not, open it yourself:
     http://127.0.0.1:4100/
   Then press "Create GitHub App".
   Waiting for GitHub to send your browser back. If that page does not load, paste its address here:
✓ Created the app, and stored its key for acme.

2. Install it. Your browser should open this address. If it does not, open it yourself:
     https://github.com/apps/lunamill-acme/installations/new/permissions?suggested_target_id=4242
   Choose all repositories, or a selection that includes lunamill-config, and press "Install".
   Waiting up to 10 minutes for the installation to show.
✓ Installed the app on 212 repositories.

The coding agent's token: running claude setup-token...
? Paste the token it printed, the line that starts sk-ant-oat01- (leave empty to do this later):
Trying the token...
✓ Stored 2 secrets and 1 variable for acme.
✓ Required "Review verdict" where the property Lunamill is "on".

✓ acme is set up.

Next, in each repository you want Lunamill in:
  1. A developer installs Lunamill once on their machine:
       curl -fsSL https://github.com/lunamill-ai/lunamill/releases/latest/download/install.sh | sh
  2. In the repository's checkout, they run:
       lunamill init
     It asks them for no token, and opens the pull request that sets the repository up.

The config every repository shares is yours to edit:
     https://github.com/acme/lunamill-config/blob/HEAD/lunamill-preset.yaml
The steps in full:
     https://github.com/lunamill-ai/lunamill/blob/v0.4.0/docs/get-started/organization.md#what-each-developer-does-next
```

- **If the code host says the App's name is taken,** change it on the
  form before you press the button.
- **If step 1's page doesn't load** when it sends your browser back, as
  over SSH, paste that page's address into the terminal.
- **The repositories you choose in step 2** are where a build can act as
  the App ([Who can use the App's key](../security/credentials.md#who-can-use-the-apps-key)).

**It worked when** it prints `✓ acme is set up.`
[What setup adds](../integrations/github-organizations.md#what-setup-adds)
says where to find each thing it made.

The preset, `lunamill-preset.yaml`, is yours to edit. Under
[`code-host`](../reference/config/code-host.md#code-host) it holds the pattern builds name their branches by.
Under [`tickets.columns`](../reference/config/tickets.md#ticketscolumns)
it names the board's column for each state; edit them there if your
columns change.

**To run it again,** as after a run that stopped, give the same command:
it does only what is missing, and ends `✓ acme is set up. Nothing to do.`
when nothing is. Asked whether to replace the coding agent's token, Enter
replaces it in its last 30 days and keeps it otherwise
([When the Claude token's year is up](../integrations/claude-code.md#when-the-claude-tokens-year-is-up)).

A build in a repository the App isn't installed on fails, and prints the
page where you add it. To replace the App's key, see
[GitHub organizations](../integrations/github-organizations.md#replacing-the-apps-key).

## What each developer does next

Send each developer these two steps, which the command printed:

1. [Install](install.md) Lunamill once on their machine.
2. In each repository's checkout, run `lunamill init`. It asks them for no
   token, and opens the pull request that sets the repository up.

[In an organization](repository.md#in-an-organization) says what that run
shows them, and what to do when it stops.
