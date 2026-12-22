# GitHub

The code host: your repository, its pull requests, the statuses on each
commit, the labels on each ticket and pull request, and the secrets the
cloud runner reads. On your machine Lunamill reaches it through the GitHub
CLI.

## You need

- **A GitHub repository with Issues on:** Settings, General, Features,
  "Issues".
- **The GitHub CLI, signed in,** for you and each teammate.
  `gh auth status` names your account. If it doesn't, install it from
  [cli.github.com](https://cli.github.com) and run `gh auth login`.

## Set it up

`lunamill init` sets the repository up
([Run `lunamill init`](../get-started/repository.md#run-lunamill-init)).

### A public repository

From December 2, 2026, GitHub blocks `pull_request_target` in a public
repository unless an Actions policy allows it, and `lunamill.yml` starts on
it. `lunamill init` adds the policy "Lunamill", for that file alone.

**It worked when** `lunamill doctor` shows:

```text
✓ pull_request_target is allowed for .github/workflows/lunamill.yml
```

If `init` can't add it, it lists it under "Left to do", and
[By hand](#a-public-repository-1) has the steps.

## What setup adds

| What it adds                                                                                           | To undo                                                                         |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Secrets for the parts you turn on, such as `LUNAMILL_BOARD_TOKEN` and `CLAUDE_CODE_OAUTH_TOKEN`        | Delete them, unless another workflow uses them                                  |
| [Labels](../reference/labels-and-statuses.md), such as `lunamill` and `merge-manual`                   | Delete them. Deleting a label removes it from every ticket                      |
| The Actions policy "Lunamill", on a public repository                                                  | Delete it under Settings, Actions, Policies                                     |
| The ruleset "Lunamill", which requires "Review verdict"                                                | Delete it under Settings, Rules, **first**, or pull requests wait on it forever |
| Statuses, comments on tickets, and a ticket for each [follow-up](../workflow/follow-ups.md) you ticked | They stay, as history                                                           |

In an organization, the organization's rule and secrets take the place of
the ruleset and the repository's secrets
([GitHub organizations](github-organizations.md#what-setup-adds)).

## Tokens and secrets

[Secrets](../security/credentials.md#secrets) lists every secret. In an
organization, the organization's GitHub App makes a token for each run. On
your personal account there is no App, since a board a person owns refuses its
token, so you make an access token that expires on a day you choose.

### When the GitHub access token expires

When it expires, the [board sync](../reference/glossary.md#board-sync),
builds in the cloud, and merges stop, and their runs fail with
`Bad credentials`. In its last 30 days, `lunamill doctor` and
`lunamill status` warn you, and so does each
[session](../reference/glossary.md#session) as it starts:

```text
? The GitHub access token expires on 2026-12-10, in 13 days. Run lunamill init to replace it
```

**To replace it,** run `lunamill init` in that repository and press Enter
at `Make a new one now?`, and it opens GitHub's page with the scopes
ticked. Choose an expiry, where 90 days is a good balance, and paste the
token, which it stores for this repository and keeps on your machine for
the next.

Your other repositories still hold the old token, and `lunamill doctor`
says so there:

```text
? LUNAMILL_BOARD_TOKEN here is older than the GitHub access token on this machine. Run lunamill init to store that one in its place
```

Run `lunamill init` in each and press Enter at
`Store the one on this machine in its place?`. Then re-run any failed run
from its page on the Actions tab.

## What Lunamill can and cannot do there

It opens pull requests, labels them, and posts their statuses. A session
never merges, nor adds `verdict-override` or `policy-override`, which are
a person's. A pull request merges itself only when
[the merge policy](../reviews/auto-merge.md) says so.

For certain people to review changes to certain files, use `CODEOWNERS`
([Is it an approval policy?](../reviews/approval-policies.md#is-it-an-approval-policy)),
as [Waiting for you on every change to a workflow](#waiting-for-you-on-every-change-to-a-workflow)
does.

### Dependabot

The dependency bot is Dependabot, set in `.github/dependabot.yml`. The
[`lunamill-deps`](../cloud/dependency-updates.md#lunamill-deps)
[skill](../reference/glossary.md#skill) and
its jobs run only where that file exists.

## Limits that come from GitHub

- **A secret can't be read back,** so `lunamill doctor` checks only that
  each is set. A wrong one fails the first run that needs it.
- **A Dependabot or fork pull request gets no Claude token,** so an
  approval policy's agent can't run on it. Read what the **Approval
  policies** status lists yourself, then add `policy-override`
  ([When `credentials` makes a pull request wait](../reviews/credentials-policy.md#when-credentials-makes-a-pull-request-wait)).
- **GitHub Free can't require a status on a private repository,** so a
  waiting approval policy there doesn't stop a merge.
- **You can't approve your own pull request,** so where you are the only
  writer, `policy-override` is how you approve
  ([When a pull request waits](../reviews/approval-policies.md#when-a-pull-request-waits)).
- **A session in the cloud can't reach GitHub,** nor the Composer packages
  it serves. Install those in
  [`commands.before-cloud-session`](../reference/config/commands.md#commandsbefore-cloud-session),
  which runs before the session, outside its sandbox, with the runner's
  network ([What a job installs](github-actions.md#what-a-job-installs)).

The workflows' limits are on
[GitHub Actions](github-actions.md#limits-that-come-from-github).

## When something goes wrong

Run `lunamill doctor`, which marks what is wrong with ✗. Runs that fail
with `Bad credentials` usually mean the
[access token expired](#when-the-github-access-token-expires).

## By hand

`lunamill init` takes each step below for you, storing every token and
key, when you check a part. These are the same steps without it. Each part
stands alone once the basics are in:
[the automated review](github-actions.md#the-automated-review),
[builds in the cloud](github-actions.md#builds-in-the-cloud),
[a board](github-projects.md#a-board), and the parts below.

### The basics

1. Write `.lunamill/config.yaml`:

   ```yaml
   version: 1 # the config file's format; always 1
   repository: your-name/your-repo # the repository on GitHub
   code-host:
     type: github # the code host
     branch-name: "{ticket}" # a build's branch, such as 12 for ticket 12
   commands:
     gate: # the commands that check a change; a build can't finish without them
       - npm test
   ```

   [`commands.gate`](../reference/config/commands.md#commandsgate) and
   [`code-host.branch-name`](../reference/config/code-host.md#code-host)
   have the rest.

2. Write Lunamill's files and open a pull request:

   ```bash
   lunamill sync
   git switch -c set-up-lunamill && git add -A
   git commit -m "Set up lunamill"
   git push -u origin set-up-lunamill
   gh pr create --fill
   ```

3. Merge it, pull your default branch, and start a new session.

**It worked when** `lunamill doctor` shows `✓ Lunamill's files match the
config`. Each other part is its config, `lunamill sync`, and
its own steps.

### A public repository

In your repository's Settings, Actions, Policies, create a policy named
"Lunamill", enforcement Active:

1. **Target** `.github/workflows/lunamill.yml` alone. A policy with no path
   would stop your own workflows.
2. **Restrict events** to all five the file starts on:
   `pull_request_target`, `pull_request_review`, `push`, `schedule`, and
   `workflow_dispatch`.

Then `lunamill doctor` shows the ✓ line under
[A public repository](#a-public-repository).

### Pull requests that merge themselves

1. List the files that may merge themselves, and run `lunamill sync`:

   ```yaml
   merge:
     automatic:
       allow:
         - docs/**
   ```

2. Turn on Settings, General, "Allow auto-merge".
3. Store a GitHub token as `LUNAMILL_AUTOMERGE_TOKEN`
   ([Secrets](../security/credentials.md#secrets)).

**It worked when** a pull request that touches only those files gets the
`merge-automatic` label. [`merge.automatic`](../reference/config/merge.md#mergeautomatic)
has the rest.

### Signed commits on Lunamill's updates

In an organization there is nothing to set up. The App makes each
update's commit on GitHub, which signs it, so it shows as "Verified" and
passes a rule that requires signed commits.

On a personal account, the commits of Lunamill's update pull requests are
unsigned without a key, and a rule that requires signed commits then
blocks every update. `lunamill init` makes and stores a key when you
check "Signed commits on Lunamill's updates", and adds its public half to
your account when the updates' token is yours. By hand:

```bash
ssh-keygen -t ed25519 -N "" -C "lunamill updates" -f lunamill-signing-key
gh secret set LUNAMILL_SIGNING_KEY < lunamill-signing-key
```

Add `lunamill-signing-key.pub` to the account whose token the updates use,
under Settings, "SSH and GPG keys", as a Signing Key. Then delete both
files. The next update's commits then show as "Verified".

### Waiting for you on every change to a workflow

Add `.github/CODEOWNERS`, and turn on "Require review from Code Owners" in
your branch rules:

```text
/.github/ @your-username
```

A pull request that changes `.github/` then lists you as a required
reviewer.

### Dependabot and Lunamill's updates

If Dependabot updates your workflow files, have it leave Lunamill's to
Lunamill's own updates
([Dependency bots](../cloud/dependency-updates.md#dependency-bots)):

```yaml
updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
    ignore:
      - dependency-name: "lunamill-ai/lunamill*"
```

### Dependabot and the poller's image

Where you build the poller from `poller/Dockerfile`
([Hosting the poller](../cloud/hosting-the-poller.md#on-a-host-that-builds-its-own-image)),
this entry opens a pull request for each new image:

```yaml
- package-ecosystem: docker
  directory: /poller
  schedule:
    interval: weekly
```
