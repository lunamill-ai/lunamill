# GitHub Actions

The cloud runner: the workflows that run the
[automated review](../reference/glossary.md#automated-review), the
[board sync](../reference/glossary.md#board-sync), builds in the cloud, and
Lunamill's other jobs. They run on GitHub's own runners, so there is
nothing to install.

## Set it up

`lunamill sync` writes the two workflow files, and `lunamill init` stores
the secrets each part needs
([Run `lunamill init`](../get-started/repository.md#run-lunamill-init)).

## What setup adds

### Workflows

`lunamill sync` writes two files under `.github/workflows/`, whichever
parts are on:

- **`lunamill.yml`** holds every run that uses Claude Code, and everything
  judged from your default branch's copy, so a pull request can't change
  how it is judged.
- **`lunamill-review.yml`** checks that Lunamill's files are in step. GitHub
  runs it from the pull request's copy, so it gets no secret.

Each calls a workflow in `lunamill-ai/lunamill` at the version
`.lunamill/config.lock` names, so an update changes one line.

#### The jobs

In a pull request's checks, a job shows under its file and group, as in
`lunamill / Default branch / Build / Session`. Each group holds these jobs:

| Group            | Jobs in it                                                                                                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| None             | Review; Answer; Approve what an approval policy found                                                                                                                                                    |
| `Pull request`   | Record the verdict; Read the change for the approval policies; Run the approval policies' commands; Run an approval policy's agent; Post the approval policies' status; Classify risk; Enable auto-merge |
| `Tickets`        | Tell the other repositories; Sync the board; Open the ticked tickets; Report                                                                                                                             |
| `Default branch` | Lunamill files in step; Require the verdict; Build; Find the conflicts; Conflict; Find the dependency pull requests; Dependency; Open the updates' pull requests; Start the Ready tickets; Unknown job   |

A job whose part is off is skipped. Times are UTC.

| Job                                       | What it does, and when                                                                                                                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Review                                    | Reviews a pull request once marked ready, and each push after, with [`pr-review`](../reference/config/pr-review.md#pr-review) on                                                                          |
| Answer                                    | Answers a review by someone who can write, and failed CI or the automated review on a pull request a cloud build opened                                                                                   |
| Approve what an approval policy found     | Records your approval when someone who can write adds `policy-override`                                                                                                                                   |
| Record the verdict                        | Posts the [review verdict](../reference/glossary.md#review-verdict) at each pull request event, and when someone adds `verdict-override`                                                                  |
| Read the change for the approval policies | Reads what a push changed, for the [approval policies](../reviews/approval-policies.md)                                                                                                                   |
| Run the approval policies' commands       | Runs each policy's command on that change                                                                                                                                                                 |
| Run an approval policy's agent            | Runs each policy's agent on it, with tools that only read                                                                                                                                                 |
| Post the approval policies' status        | Posts "Approval policies"                                                                                                                                                                                 |
| Classify risk                             | Labels a pull request `merge-automatic` or `merge-manual`, posts "Who merges", and turns auto-merge on for the first, with [`merge.automatic.allow`](../reference/config/merge.md#mergeautomatic) set     |
| Enable auto-merge                         | Lets Dependabot's pull requests merge themselves, but never a major version or one that names Lunamill                                                                                                    |
| Tell the other repositories               | Tells a [ticket's other repositories](../workflow/across-repositories.md) that its pull request opened, merged, or closed                                                                                 |
| Sync the board                            | Updates the board at Lunamill's commands, pull request events, and 07:00, with [`tickets.board`](../reference/config/tickets.md#tickets) set                                                              |
| Open the ticked tickets                   | Opens a ticket for each [follow-up](../reference/glossary.md#follow-up) ticked in a pull request that merged                                                                                              |
| Report                                    | Sends lunamill.ai each ticket's state and each pull request's history, at pull request events and 07:00, with [usage reporting](../usage/cloud-builds.md#the-report-job) on. Early access                 |
| Lunamill files in step                    | Fails when Lunamill's files differ from what your config would write, on each pull request and push to the default branch                                                                                 |
| Require the verdict                       | Makes "Review verdict" required, at the first push after the setup merges, with `pr-review` on                                                                                                            |
| Build                                     | Builds a ticket, started by the poller, `lunamill build N`, or by hand                                                                                                                                    |
| Find the conflicts                        | Starts a Conflict run for each pull request that conflicts, at a push to the default branch and 09:00                                                                                                     |
| Conflict                                  | Resolves one pull request's conflict with the default branch                                                                                                                                              |
| Find the dependency pull requests         | Starts a Dependency run for each of Dependabot's open pull requests, at 01:00, 13:00, and 19:00                                                                                                           |
| Dependency                                | Moves one of Dependabot's pull requests along                                                                                                                                                             |
| Open the updates' pull requests           | Opens a pull request for a new release or a changed preset, at 01:00, 13:00, and 19:00 ([Updating](../maintain/updating.md#what-happens))                                                                 |
| Start the Ready tickets                   | The [poller](../reference/glossary.md#poller): starts a build for each ticket in Ready, every [`builds.poll-minutes`](../reference/config/builds.md#builds) minutes, with `builds.trigger: github-action` |
| Unknown job                               | Fails a run started by hand with a job it doesn't know ([Starting a job by hand](#starting-a-job-by-hand))                                                                                                |

Review, Answer, Build, Conflict, and Dependency use Claude Code, each as
[three jobs](../security/cloud-runs.md#what-a-cloud-run-is): Prepare,
Session, and Publish. The Dependabot
jobs run once `.github/dependabot.yml` exists. "Review verdict", "Automated
review", "Approval policies", and "Who merges" are statuses, not jobs, and
a branch rule can require one.

"Lunamill files in step" also fails while GitHub has switched `lunamill.yml`
off:

```text
GitHub switched lunamill.yml off after 60 days with no activity, so nothing posts "Review verdict" here. Enable it on the Actions tab, or run: gh workflow enable lunamill.yml. Then push a commit to this pull request.
```

"Require the verdict" works through the `lunamill` property in an
organization, and as a ruleset with your build token on your personal account.
Where it can't, a line starting `?` says who does it.

#### With a part off

- **With the review off,** each pull request gets a passing "Review
  verdict" that reads "The automated review is off".
- **With builds in the cloud off,** meaning no build token and no App's
  key, a run a pull request started passes and says so, and one a person or
  the poller started fails:

  ```text
  #31 waits for an answer, and no build token is set, so no session ran. Builds in the cloud are off: lunamill init turns them on.
  No build token: set the secret LUNAMILL_BUILD_TOKEN, or LUNAMILL_BOARD_TOKEN.
  ```

#### What a job installs

Each job installs the version of Lunamill your repository names. Before the
[session](../reference/glossary.md#session) starts, outside its
sandbox and with the runner's network, the Session job runs `npm ci` when
your root has a `package-lock.json`, then
[`commands.before-cloud-session`](../reference/config/commands.md#commandsbefore-cloud-session),
and then installs Claude Code, on Node from `engines.node` in
`package.json`, or 22.

### An organization's poller

`lunamill init --org` writes `.github/workflows/lunamill-poller.yml` into
the organization's `lunamill-config`. Its poller reads the organization's
board and starts the build of each ticket in Ready, in every repository
([The poller](../cloud/builds-from-the-board.md#the-poller)). Where
the organization [hosts its poller](../cloud/hosting-the-poller.md), the
file keeps only the job below.

Its second job runs at 01:00 and by hand. When a newer release is out, it
opens a pull request in `lunamill-config`: merge it as you would any
update.

## Tokens and secrets

The Session job gets only the coding agent's token and your own secrets,
such as the one your `.npmrc` reads. The jobs that write to GitHub get the
App's key or the build token
([What each job holds](../security/cloud-runs.md#what-each-job-holds)).

### Who a cloud session acts as

**With an organization's App,** each job makes a token from the App's key.
A build's pull request, comments, and commits are the App's, such as
`lunamill-acme[bot]`, and each commit names Claude as co-author. GitHub
signs the commits, so they show as "Verified" and pass a rule that
requires signed commits, with nothing to turn on.

Where the App isn't installed,
[Prepare](../reference/glossary.md#prepare) fails:

```text
Lunamill's app for acme is not installed on acme/web. An owner of acme adds it: https://github.com/organizations/acme/settings/installations
```

**Without one,** it acts as the owner of `LUNAMILL_BUILD_TOKEN`, or
`LUNAMILL_BOARD_TOKEN`. Its commits name Claude as author and that account
as committer, and are unsigned. For builds as an account of their own, store that
account's token.

**Either way,** a squash merge's commit on your default branch is signed by
GitHub. The review posts its
verdict with the workflow's own token, so a build can't pass its own
review.

The repository variable `LUNAMILL_BUILD_MODEL` chooses the model, as a name
Claude Code's `--model` takes, such as `sonnet`. Unset, it is Claude
Code's default:

```bash
gh variable set LUNAMILL_BUILD_MODEL --body sonnet
```

## What Lunamill can and cannot do there

GitHub runs `lunamill.yml` as your default branch has it, so a session
can't change it
([A change to a workflow file](../cloud/cloud-builds.md#a-change-to-a-workflow-file)).

## Limits that come from GitHub

- **A job stops at 6 hours,** so a
  [`cloud.max-minutes`](../reference/config/cloud.md#cloudmax-minutes)
  value above 350 does nothing.
- **GitHub limits how many jobs an account runs at once,** so builds beyond
  that wait in line.
- **Scheduled runs come every five minutes at most,** and can start late.
- **A fork's pull request gets no secrets,** so no session runs on it, and
  its verdict waits for a person.
- **A public repository needs an Actions policy** from December 2, 2026
  ([A public repository](github.md#a-public-repository)).
- **A private repository is billed each job rounded up to a minute,** so a
  cloud run costs at least three, and so does each push the approval
  policies read ([What a run costs](../cloud/cloud-builds.md#what-a-run-costs)).
- **GitHub switches off a public repository's scheduled workflow after 60
  days with no activity,** and every job in `lunamill.yml` with it. Enable
  it, then push a commit to each pull request with no verdict.
- **A trigger can't read the default branch's name,** so after renaming it,
  run `lunamill sync`.
- **The workflow's own token can be write in an older repository.** Make it
  read-only; `lunamill doctor` checks.
- **A run's artifacts are kept up to seven days,** and anyone signed in to
  GitHub can download a public repository's.

## When something goes wrong

- **The poller's comment says "Could not start a build ... answered
  403":** give the token the scopes
  [Secrets](../security/credentials.md#secrets) names.
- **A review on a pull request that conflicts starts nothing,** since
  GitHub runs no workflow for it. Once a Conflict run clears it, start the
  answer by hand.

## By hand

### Starting a job by hand

On the Actions tab, open the "Lunamill" workflow and choose "Run
workflow". Its form has four fields: "What to run", "The ticket's key, for
a build", "The pull request's number, to answer its checks or a review",
and "The review's number, to answer a review".

- **A build:** leave "What to run" empty, and type the ticket's key, such
  as `12`.
- **`answer`, `conflict`, or `dependency`:** type it in "What to run", and
  the pull request's number. For `answer`, a review's number answers that
  review.
- **`conflicts`, `dependencies`, `updates`, `board`, or `poller`:** type it
  in "What to run", and leave the rest empty.

`lunamill init` stores these tokens when you check the part; these are the
steps without it.

### The automated review

1. Store your Claude token as `CLAUDE_CODE_OAUTH_TOKEN`
   ([Secrets](../security/credentials.md#secrets)).
2. Write `pr-review: true` in `.lunamill/config.yaml`, and run
   `lunamill sync`.
3. Optionally, write `.github/review-notes.md`: what a reviewer must know
   that your `CLAUDE.md` doesn't say.

**It worked when** a pull request you mark ready gets the review's
comments and a "Review verdict" status.

### Builds in the cloud

1. Store your Claude token as `CLAUDE_CODE_OAUTH_TOKEN`.
2. Store a GitHub token that can push as `LUNAMILL_BUILD_TOKEN`, or as
   `LUNAMILL_BOARD_TOKEN` with the `workflow` scope.

Then `lunamill build 12` starts one. To start builds from the board, set
[`builds.trigger`](../reference/config/builds.md#builds)
([Builds from the board](../cloud/builds-from-the-board.md)).
