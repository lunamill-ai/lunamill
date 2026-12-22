# GitHub organizations

What `lunamill init --org` sets up once for every repository of an
organization, and what to do when its secrets don't reach yours. The
examples use `acme` for the organization.

## You need

An owner of the organization, with the GitHub CLI signed in, Claude Code,
and the `lunamill` command. `lunamill init --org` offers to grant the CLI
the `admin:org`, `project`, and `workflow` permissions it lacks.

## Set it up

An owner runs `lunamill init --org` once
([Set an organization up, once](../get-started/organization.md#set-an-organization-up-once)).

## What setup adds

| What `lunamill init --org` adds                                                                                                                        | Where it is, in the organization's Settings unless it says otherwise |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| The GitHub App "Lunamill for acme", on the repositories the owner chose                                                                                | Developer settings, GitHub Apps                                      |
| The secrets `LUNAMILL_APP_PRIVATE_KEY` and `CLAUDE_CODE_OAUTH_TOKEN`, and the variable `LUNAMILL_APP_CLIENT_ID`                                        | Secrets and variables, Actions                                       |
| The repository `acme/lunamill-config`, with the [preset](../reference/glossary.md#preset) and the [poller](../reference/glossary.md#poller)'s workflow | Among the organization's repositories                                |
| The property `lunamill`, `on` for each repository whose setup merged                                                                                   | Custom properties                                                    |
| The rule "Lunamill", which requires "Review verdict" wherever the property is `on`                                                                     | Rules. Not on GitHub's Free plan                                     |
| A board, or the columns and fields yours lacked                                                                                                        | The organization's Projects                                          |

No command takes these out:
[Taking an organization's setup out](../maintain/removing.md#taking-an-organizations-setup-out)
orders the steps.

## Tokens and secrets

Each job makes a token from the App's key, which lasts an hour.
[When the Claude token's year is up](claude-code.md#when-the-claude-tokens-year-is-up)
says how an owner replaces the Claude token.

### Replacing the App's key

When the key may have leaked, an owner generates a new one on the App's
page, under Developer settings, GitHub Apps, and stores it:

```bash
gh auth refresh -s admin:org
gh secret set LUNAMILL_APP_PRIVATE_KEY --org acme --visibility all < FILE.pem
```

Write `--repos NAME,NAME` for `--visibility all` if the secret was
narrowed. Then delete the old key on the App's page, and the file. A
wrong key fails the step "Sign in" of the next build's
[Prepare](../security/cloud-runs.md#what-a-cloud-run-is) job.

### A key for a poller you host

A [poller you host](../cloud/hosting-the-poller.md) signs in as the App
with a key of its own, which GitHub shows once:

1. Open the App's page, under your organization's Settings, Developer
   settings, GitHub Apps. The Client ID at the top is the poller's
   `LUNAMILL_APP_CLIENT_ID`.
2. Under "Private keys", choose "Generate a private key". The `.pem` file
   your browser downloads holds the poller's `LUNAMILL_APP_PRIVATE_KEY`.
3. Delete the file once the poller runs. A new container needs the key
   again, so keep it in your host's secrets, or make another.

Whoever can read the server's settings can act as the App on every
repository it is installed on, pushing code included. If that may have
happened, delete this key on the same page. Your organization's workflows
keep working, since they sign in with another key.

## What Lunamill can and cannot do there

The App's tokens reach only the repositories it is installed on, and a
[session](../reference/glossary.md#session)'s token can't change a workflow file or a repository's
properties. A build's commits are unsigned, so GitHub shows no "Verified"
on them. An update's commit is signed by GitHub.

## Limits that come from GitHub

- **github.com only,** not GitHub Enterprise Server.
- **Dependabot's pull requests don't merge themselves under the App,**
  since that job reads Dependabot's secrets, and `lunamill init --org`
  stores the App's key for Actions alone. GitHub never shows a key again,
  so to change that, generate a second key on the App's page and store it
  for Dependabot, keeping the first:

  ```bash
  gh secret set LUNAMILL_APP_PRIVATE_KEY --org acme --visibility all --app dependabot < FILE.pem
  ```

### On GitHub's Free plan

GitHub Free shares an organization's secrets only with its public
repositories, and has no organization-wide rules. There,
`lunamill init --org` makes `lunamill-config` public, so anyone can read
the shared config.

- **A public repository** gets the review and builds in the cloud. Once
  its setup merges, an admin runs `lunamill init` again there, to require
  "Review verdict".
- **A private repository** can't follow a
  [preset](../concepts/presets.md) that turns on a board, the review, or
  builds from the board, as the one `lunamill init --org` writes does.
  `lunamill init` stops and changes nothing:

  ```text
  ✗ The presets turn on a board, the review, and builds that start from the board. They need acme's secrets, and GitHub Free does not share them with a private repository.
  ```

  Make the repository public or move to a paid plan, then run
  `lunamill init` again. To build only on your machine, leave that preset
  unchecked.

## When something goes wrong

A run that fails after an update with `403 Resource not accessible by
integration` usually means the new release needs a permission the App
lacks. An owner accepts GitHub's request beside the App, under the
organization's GitHub Apps, then re-runs it.

### When the organization's secrets do not reach you

Send an owner of the organization what `lunamill init` printed:

```text
✗ The presets turn on a board, the review, and builds that start from the board. They need acme's secrets, and those do not reach acme/web.
An owner of acme gives acme/web access to each of these, under "Repository access". Then run lunamill init again.
  Secrets: LUNAMILL_APP_PRIVATE_KEY, and CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY
     https://github.com/organizations/acme/settings/secrets/actions
  Variable: LUNAMILL_APP_CLIENT_ID
     https://github.com/organizations/acme/settings/variables/actions
```

If `init` went on instead, send the lines from "Secrets" on, with your
own names in them. On each page, the owner opens each secret and the variable, and under
"Repository access" picks a choice that includes your repository. **It
worked when** `lunamill init`, run again, says the App's key and the
Claude token are stored.

If the owner keeps them from you on purpose, build only on your machine,
leaving those presets out of `lunamill init` and
[`presets`](../reference/config/presets.md#presets). Or store
`LUNAMILL_BOARD_TOKEN` and `CLAUDE_CODE_OAUTH_TOKEN` on the repository
yourself ([Secrets](../security/credentials.md#secrets)).

## By hand

### Limiting who can use the App's key

- **To install the App on chosen repositories only,** change its
  repository access on its "Configure" page, under the organization's
  GitHub Apps.
- **To narrow each secret to chosen repositories,** change its "Repository
  access" under Secrets and variables, Actions.

### Taking the App out

Once every repository has had `lunamill remove` merged, uninstall the App
under the organization's GitHub Apps, then delete it under Developer
settings.
