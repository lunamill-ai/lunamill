# Usage from builds in the cloud

_Early access: app.lunamill.ai is invite-only for now._

Send what your builds, reviews, and answers in the cloud cost to
[your dashboard](dashboard.md), beside what your machine sends. They use a
key of their own, kept as a secret.

## Turn it on

Sign in on your machine first, with
[`lunamill login`](README.md#turn-it-on). Then run the command for where your
repository is:

- **In an organization:** an owner runs
  `lunamill init --org https://github.com/acme`. Once is enough for all of its repositories, and you can run it again on an
  organization that is already set up
  ([Set an organization up once](../get-started/organization.md#set-an-organization-up-once)).
- **On your personal account:** run `lunamill init` in each repository, also
  one that is already set up. It asks about usage only in a repository with the
  automated review or [builds in the cloud](../cloud/cloud-builds.md) on.

Either asks this:

```text
? Send the usage of builds in the cloud to lunamill.ai, as this machine sends its own? Each session's models, tokens, cost, and outcome, by repository and ticket, never code or prompts. Press Enter for yes:
```

Then it makes the key and stores it for you:

```text
Usage of builds in the cloud. Your browser should open this address. If it does not, open it yourself:
     https://app.lunamill.ai/activate?code=WDJB-MJHT
   Confirm the code WDJB-MJHT. Waiting up to 15 minutes.
✓ Confirmed by sam. Cloud builds in acme report to sam's workspace.
```

## Whose dashboard it shows on

A machine's usage goes to the dashboard of the person who ran `lunamill login`
on it. Builds in the cloud go to the dashboard of the person who confirmed the
code. Only that person can open it, and it is what `lunamill init` calls their
workspace.

**A team shares one dashboard for its organization.** Each of you opens the
menu beside the Lunamill logo, picks **Add an organization**, and joins yours.
The shared dashboard then shows what everyone who joined did, and you can
filter it to one person or to builds in the cloud.

- **It holds the organization's own repositories only.** What you do in any
  other repository stays on your own dashboard.
- **Joining shares what you already sent** from those repositories, too.
- **When your organization isn't listed,** someone who owns it may have to
  approve Lunamill in its settings on your code host, under "Third-party
  access". If it uses single sign-on, sign in to it there first.

## What each run sends

| Run                                                                         | What it sends when it ends                                                                  |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Build, answer, conflict, or dependency                                      | Its requests, working time, skills and agents, how it ended, and its pull request's history |
| Review                                                                      | The same, without the pull request's history                                                |
| A run your [dependency bot](../reference/glossary.md#dependency-bot) starts | Nothing: your code host gives it no secret                                                  |

Two jobs hold the key: [Publish](../reference/glossary.md#publish), the last
of each run, and [Report](#the-report-job), below. Neither runs an AI, and the
job that runs one never sees the key ([What each job
holds](../security/cloud-runs.md#what-each-job-holds)).

A run that can't send still passes, and says so in its log. The next
morning's Report job sends what it kept:

```text
Usage not sent: https://api.lunamill.ai answered 503.
```

## The Report job

A job named "Report" sends what your code host records, so a merge no session
watched still reaches the dashboard. It sends:

- **Each ticket with the `lunamill` label:** its state, and its moves to Ready.
- **Every pull request in the repository,** Lunamill's or not: when it opened,
  was marked ready, and merged or closed, and its CI runs.

| When it runs                                                                                            | Which pull requests it sends               |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| A pull request opens, closes, reopens, is marked ready, or is made a draft                              | That one                                   |
| Each day at 07:00 UTC, and when you start the [board sync](../reference/glossary.md#board-sync) by hand | Every one that changed in the last 14 days |

It sends the same facts again each time, and lunamill.ai keeps one of each. A
ticket you close by hand shows by the next morning.

**To send a repository's past,** the person who confirmed the code runs this
once, in a clone of it. It uses their machine's key, so it reaches the same dashboard. It sends states, dates, and CI runs only: what
those tickets cost was never recorded, so it can't be sent:

```console
$ lunamill telemetry report --days 180
Sent 2,901 events: 61 ticket states, 48 moves to Ready, 1,502 pull request states, and 1,290 CI runs. 2,901 were new to app.lunamill.ai.
```

It doesn't bring back anything dated before the dashboard's usage was last
[deleted](dashboard.md#delete-what-was-sent).

## Check it

On a machine that is signed in, `lunamill doctor` has a line for it:

```text
✓ Telemetry key in GitHub Actions
```

When the key is missing, that line starts `? No telemetry key` and says what
to run.

## Turn it off

Revoke its key on [the Machines page](dashboard.md#keys), which stops it at
once. Then delete the secret. In an organization:

```bash
gh secret delete LUNAMILL_TELEMETRY_TOKEN --org acme
```

On your personal account, in each repository:

```bash
gh secret delete LUNAMILL_TELEMETRY_TOKEN --repo your-name/your-repo
```

With the secret gone, the command that made it, `lunamill init --org` or
`lunamill init`, asks again the next time you run it. Enter means yes.

## Limits

- **[Approval policies](../reviews/approval-policies.md) aren't counted.** Their
  agent runs outside any session, so nothing measures it.
- **Nobody checks the numbers.** Lunamill reads them from what the
  coding agent wrote on the machine the run used, and nothing outside that
  machine confirms them.
