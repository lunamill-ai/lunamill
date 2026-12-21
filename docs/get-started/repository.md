# Set up a repository

Set a repository up with `lunamill init`, on your personal account or in an
organization an owner has set up. You end with a pull request that adds
the parts you chose.

## What you need

- A repository on a supported code host, with tickets on, and the code
  host's command-line tool signed in
  ([GitHub's You need](../integrations/github.md#you-need)).
- A supported coding agent, signed in
  ([Claude Code's You need](../integrations/claude-code.md#you-need)).
- [The `lunamill` command](install.md).

## Run `lunamill init`

In your repository, on its default branch:

```bash
lunamill init
```

In a repository with no commits, it offers to push a first one. When
your account or organization has a repository named `lunamill-config`,
init asks which of its [presets](../concepts/presets.md), config
several repositories share, this one follows.

Then it asks which parts you want. Each is optional, and the first three
start checked:

- [An automated review of every pull request](../reviews/automated-review.md)
- [A board](../workflow/board.md)
- [Builds in the cloud](../cloud/cloud-builds.md)
- [Builds that start when you move a card to Ready](../cloud/builds-from-the-board.md)
- [Pull requests that merge themselves](../reviews/auto-merge.md)
- [Signed commits on Lunamill's updates](../integrations/github.md#signed-commits-on-lunamills-updates),
  on a personal account only

It asks these, in this order, and skips any that a preset or your
config already answers:

| Question                                                              | When it's asked                                        | What you do                                                                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| How to name the branch a build pushes                                 | Always                                                 | Press Enter for `{ticket}`, or type a pattern ([`code-host`](../reference/config/code-host.md#code-host)) |
| Which spec tool you use                                               | Always                                                 | Choose None, unless you want one ([`specs`](../reference/config/specs.md#specs))                          |
| Which board                                                           | With "A board"                                         | Choose a new one with Lunamill's columns, or one you have                                                 |
| Which files may merge without you                                     | With "Pull requests that merge themselves"             | Type patterns, such as `docs/**`                                                                          |
| Where [the poller](../cloud/builds-from-the-board.md#the-poller) runs | With "Builds that start when you move a card to Ready" | Choose the cloud runner on a schedule, or a server you host                                               |
| Which command checks a change                                         | Always                                                 | Type it, such as `npm test` ([Your commands](commands.md))                                                |
| The token your `.npmrc` reads                                         | When it reads one                                      | Paste a read-only token ([Private npm packages](../integrations/private-npm.md#private-npm-packages))     |

For a board you already have, init reads it and has your coding agent
match its columns and your ticket fields to Lunamill's. You confirm, and
nothing is guessed after that.

At "Go ahead?", type `y`, since Enter alone answers no. It writes
[its files](../maintain/removing.md), runs your command, and opens a pull
request, or commits nothing when the command fails:

```text
✓ npm run check passes here.
✓ Opened acme/web#41, "Set up Lunamill".
Merge it to finish. Nothing else is left to do.

After it merges:
  1. Come back to main and bring it up to date:
       git switch main && git pull
  2. Start a new session of your coding agent here. It loads Lunamill from the files now in your repository.
  3. Refine a ticket with /lunamill-refine N, then build it with /lunamill-build N.
The steps in full:
     https://github.com/lunamill-ai/lunamill/blob/v0.4.0/docs/get-started/quick-start.md#4-open-a-ticket
```

**It worked when** init prints `✓ Opened`, and after the merge
`lunamill doctor` shows ✓ on every line, or `-` for a part you left off.

### On your personal account

Init asks for up to two tokens, each only when a part you chose needs it:

- **The coding agent's token,** for the review or builds in the cloud.
  Init runs `claude setup-token`: paste the line it prints, starting
  `sk-ant-oat01-`.
- **The code host's access token,** for a board, builds in the cloud, or
  pull requests that merge themselves. Generate it on the page init
  opens, with an expiry such as 90 days
  ([GitHub's tokens](../integrations/github.md#tokens-and-secrets)).

Each is stored in the repository's secrets and
[on your machine](../security/credentials.md#who-handles-a-token), so
your next repository asks for neither. Init prints the first line below,
and in your next repository the second:

```text
It belongs to sam. Stored for sam/api, and on this machine for your next repository.
✓ Stored 2 secrets for sam/web from this machine.
```

### In an organization

Init asks you for no token. The `Organization` row of the list it prints
first reads one of five ways:

```text
  Organization     acme, set up: its app's key and its Claude token are stored
  Organization     acme, not set up: an owner runs lunamill init --org https://github.com/acme
  Organization     acme, set up, but its secrets do not reach this repository: GitHub Free shares them only with public repositories
  Organization     acme, set up, but its secrets do not reach this repository: GitHub Free shares them only with public repositories, or an owner narrowed them
  Organization     acme: its secrets could not be listed (gh api repos/acme/web/actions/organization-secrets?per_page=100&page=1: gh: You must have repository read permissions or have the repository secrets fine-grained permission. (HTTP 403))
```

- **Set up:** you choose the organization's presets this repository
  follows.
- **Not set up:** ask an owner to
  [set the organization up](organization.md#set-an-organization-up-once).
- **Its secrets do not reach this repository:**
  [When the organization's secrets do not reach you](../integrations/github-organizations.md#when-the-organizations-secrets-do-not-reach-you)
  says what to ask an owner for.
- **Could not be listed:** if the reason is that you lack access, ask for
  write access, which setup needs anyway.

Until an owner sets the organization up, or shares its secrets with you, the review and builds in the cloud
stay off, and init stops if a preset turns on a board, the review, or
builds from the board.

**It worked when** the row reads "set up". If your first build in the
cloud then fails with this line, an owner adds your repository on the
page it names:

```text
Lunamill's app for acme is not installed on acme/web. An owner of acme adds it: https://github.com/organizations/acme/settings/installations
```

## What is left for you

When something is, init lists it:

```text
✓ Opened acme/web#41, "Set up Lunamill".
Merge it to finish. Left to do:
  1. Add the commands that check a change, under commands.gate in .lunamill/config.yaml
```

Do each step. Where one needs more:

- **Adding a gate command:** [Your commands](commands.md).
- **Running the poller on your own server:**
  [Hosting the poller](../cloud/hosting-the-poller.md#hosting-the-poller-own-server).
- **Letting the workflow run in a public repository:**
  [A public repository](../integrations/github.md#a-public-repository-1).
- **When the code host refused the push,** push the branch
  `set-up-lunamill` and open the pull request yourself.

## Changing it later

Run `lunamill init` again to turn a part on or off. It asks again for no
secret that is set, and opens a pull request titled "Change Lunamill's
config".
