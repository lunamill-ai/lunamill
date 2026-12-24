# Tokens and secrets

This page says who handles each token, where it is kept, and how
`lunamill doctor` checks them.

## Who handles a token

Your [sessions](../reference/glossary.md#session) use your own sign-ins
to the code host's command-line tool and to the coding agent ([GitHub](../integrations/github.md#you-need) and
[Claude Code](../integrations/claude-code.md#you-need) say how). A
[session in the cloud](cloud-runs.md#what-a-cloud-run-is) is given no
token of the code host's.

- **In an organization, nobody on the team handles a token.** A teammate
  needs the two sign-ins and the `lunamill` command
  [installed](../get-started/install.md). Each job that needs a token
  makes one from the organization's app, whose key an owner stored once
  when they
  [set it up](../get-started/organization.md#set-an-organization-up-once).
- **On your personal account, `lunamill init` asks you for two tokens
  and stores them.** One is the code host's access token, which a
  personal account needs in place of an app
  ([GitHub](../integrations/github.md#tokens-and-secrets) says why), and
  the other is the coding agent's. You paste each when `init` asks, and
  it stores both in the repository's secrets and in
  [a file on your machine](#the-file-on-your-machine), with no step of
  your own outside `init`. A second person joining needs only the
  sign-ins and the command.

Lunamill warns you in each token's last month
([When the GitHub access token expires](../integrations/github.md#when-the-github-access-token-expires),
[When the Claude token's year is up](../integrations/claude-code.md#when-the-claude-tokens-year-is-up)).

**Who a run acts as, in an organization.** The app: a build's pull
request, comments, and commits are from "Lunamill for acme", and each
commit names the coding agent as co-author. The automated review posts as
`github-actions`, so a build can't pass its own review.

## Secrets

In an organization, `lunamill init --org` stored these once, for every
repository:

| What the organization holds          | What it is for                                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LUNAMILL_APP_PRIVATE_KEY`, a secret | The key of the organization's GitHub App, from which each job makes a token. [Replacing the App's key](../integrations/github-organizations.md#replacing-the-apps-key) has the steps |
| `LUNAMILL_APP_CLIENT_ID`, a variable | Which App the key belongs to                                                                                                                                                         |
| `CLAUDE_CODE_OAUTH_TOKEN`, a secret  | What pays for sessions, or `ANTHROPIC_API_KEY` for an API key                                                                                                                        |
| `LUNAMILL_TELEMETRY_TOKEN`, a secret | A key that can only send [usage](../usage/cloud-builds.md) to lunamill.ai. Early access                                                                                              |

On your personal account, `lunamill init` stores these on each repository, and
so does an organization's repository its secrets don't reach
([When the organization's secrets do not reach you](../integrations/github-organizations.md#when-the-organizations-secrets-do-not-reach-you)):

| Secret                     | What reads it                                                                          | How to make it                                                                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLAUDE_CODE_OAUTH_TOKEN`  | The automated review, and builds in the cloud                                          | `claude setup-token`, on your machine. It bills your Claude subscription, and lasts a year                                                                 |
| `LUNAMILL_BOARD_TOKEN`     | A board. Also builds in the cloud, when `LUNAMILL_BUILD_TOKEN` is not set              | [A classic token](https://github.com/settings/tokens/new?scopes=repo,project,workflow&description=Lunamill%20board) with `repo`, `project`, and `workflow` |
| `LUNAMILL_BUILD_TOKEN`     | Builds in the cloud. Optional with a board token; used instead of it when both are set | [A classic token](https://github.com/settings/tokens/new?scopes=repo,workflow&description=Lunamill%20builds) with `repo` and `workflow`                    |
| `LUNAMILL_AUTOMERGE_TOKEN` | Pull requests that merge themselves                                                    | [A classic token](https://github.com/settings/tokens/new?scopes=repo&description=Lunamill%20auto-merge) with `repo`                                        |
| `LUNAMILL_SIGNING_KEY`     | Signed commits on Lunamill's updates. Read by the updates' job alone                   | [Signed commits on Lunamill's updates](../integrations/github.md#signed-commits-on-lunamills-updates)                                                      |
| `LUNAMILL_TELEMETRY_TOKEN` | What sends [usage](../usage/cloud-builds.md) to lunamill.ai. Early access              | `lunamill init` makes it when you say yes                                                                                                                  |

The account that makes a token is the one its work is done as, and must
be able to write to the repository, and to the Project for the board
token.

**One GitHub token is enough for everything:** a classic token with
`repo`, `workflow`, and, with a board, `project`, stored under each name,
as `init` does. Any workflow a pull request from the repository adds can
read every secret, so separate tokens protect little.

Builds and auto-merge also take a fine-grained token, with read and write
access to Contents and Pull requests, and for builds Issues, Workflows,
and Actions too. The board token must be classic.

`lunamill init` stores them for you. To set them by hand instead, run the
lines for your parts:

```bash
claude setup-token
gh secret set CLAUDE_CODE_OAUTH_TOKEN   # the review, or builds in the cloud
gh secret set LUNAMILL_BOARD_TOKEN       # a board
gh secret set LUNAMILL_BUILD_TOKEN       # builds in the cloud, with no board
gh secret set LUNAMILL_AUTOMERGE_TOKEN   # pull requests that merge themselves
```

The terminal may wrap what `claude setup-token` prints: join it into one
line before you paste it, or every run that uses it fails. For a private
npm registry, each variable your `.npmrc` reads is stored twice
([Private npm packages](../integrations/private-npm.md#private-npm-packages)).

- **To pay by the token instead of a subscription,** store an API key
  from the [Claude Console](https://platform.claude.com) as
  `ANTHROPIC_API_KEY`. A workflow uses it when `CLAUDE_CODE_OAUTH_TOKEN`
  is not set, and Claude Code's own docs advise it for a secret several
  repositories share.
- **To choose the model a cloud session uses,** set the variable
  `LUNAMILL_BUILD_MODEL` to a model Claude Code accepts, such as `opus`,
  `sonnet`, or a full model name: `gh variable set LUNAMILL_BUILD_MODEL --body opus`.

## Who can use the App's key

An organization's secrets reach every repository of the organization, or
only its public ones on
[GitHub's Free plan](../integrations/github-organizations.md#on-githubs-free-plan),
and a workflow on a branch of any of them can read the key. So anyone who
can push a branch there can act as the app on every repository it is
installed on.

An owner limits that by hand
([Limiting who can use the App's key](../integrations/github-organizations.md#limiting-who-can-use-the-apps-key)
says where):

- **Install the app only where that is acceptable.**
- **Narrow each secret to chosen repositories.** Elsewhere, the review
  and builds in the cloud stop working, and `lunamill init` stops if a
  [preset](../concepts/presets.md) turns on a board, the review, or
  builds from the board, as the one `lunamill init --org` writes does.
- **Replace the key,**
  [by hand](../integrations/github-organizations.md#replacing-the-apps-key).
  It never expires by itself.

**A [poller you host](../cloud/hosting-the-poller.md) holds a key of its
own on its server,** and whoever can read that server's settings can act
as the App the same way.
[A key for a poller you host](../integrations/github-organizations.md#a-key-for-a-poller-you-host)
says how to take it back.

On your personal account, anyone who can push a branch can read the
repository's secrets the same way.

## Checking the setup

Run `lunamill doctor`. **It worked when** it shows ✓ on every line, or -
for a part you left off: you're signed in, each secret your parts read is
set, and no token is about to expire.

It doesn't try the tokens kept on your machine: `lunamill init` asks for
a new one when the code host refuses it.

## The file on your machine

`lunamill init` keeps each token in `~/.config/lunamill/credentials.yaml`,
or under `$XDG_CONFIG_HOME`. Only you can read it, and one file, outside
every repository, serves them all:

```yaml
github:
  github.com/sam:
    token: ghp_...
    pasted: 2026-11-27
    expires: 2027-02-25
claude-code:
  github.com/sam:
    CLAUDE_CODE_OAUTH_TOKEN: sk-ant-oat01-...
    pasted: 2026-11-27
```

`pasted` is the day you gave each token, and `expires` the access token's
expiry, or `never`, which `lunamill doctor` and `lunamill status` read.

- **The tokens are read from the file alone,** never from a variable of
  the same name in your environment.
- **Lunamill refuses a file others can read,** as `ssh` refuses a
  private key, and prints the `chmod` that fixes it.
- **A session can't read it.** Lunamill stops a session that tries.

Beside it, `presets.yaml` records the [presets](../concepts/presets.md)
you last followed, which `lunamill init` offers in your next repository.

## Removing Lunamill

`lunamill remove` lists each token on your machine among what is left to
do by hand, since another repository may use it
([Removing it](../maintain/removing.md#removing-it)).
