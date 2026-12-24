# Limitations

What Lunamill doesn't do, so you know before you rely on it. A limit that
comes from one tool is on that tool's page under
[Integrations](../integrations/README.md).

## Everywhere

- **It runs on macOS and Linux,** and on Windows only through WSL.
  Running on Windows itself is
  [_Planned_](../developing.md#what-is-built).
- **Repositories under your personal account get no app.** Builds there act
  with an access token of yours
  ([Who handles a token](../security/credentials.md#who-handles-a-token)).
- **A [build](../reference/glossary.md#build) needs the command that checks
  a change,** [`commands.gate`](../reference/config/commands.md#commandsgate).
  Lunamill can't guess how your project is checked.
- **The order of the workflow is fixed.** The
  [six states](../workflow/board.md#the-six-states) of a ticket, and their
  order, cannot change. A [plugin](../concepts/plugins.md) can
  replace how a ticket is refined, built, or proved, or how a conflict is
  resolved: how a step works, not the steps
  ([why](design.md#the-order-of-the-workflow-is-fixed)).
- **Nothing caps what a ticket costs.** Each ticket's cost is recorded.
- **A build that stops isn't started again for you.** Move it to Ready
  again to retry it.
- **Review by teams is your code host's to enforce.** A
  [session](../reference/glossary.md#session) obeys anyone who can write
  to the repository, an [approver](../reference/glossary.md#approver).
  Required reviewers for a folder, and a number of approvals, are set on
  your code host as usual.

## In the cloud

- **With an organization's scheduled
  [poller](../reference/glossary.md#poller), a build starts at its next
  pass:** every 5 to 30 minutes, as
  [`builds.poll-minutes`](../reference/config/builds.md#builds) sets, and
  later when the code host is busy. A
  [poller you host](../cloud/hosting-the-poller.md), for a repository or
  a whole organization, starts one within a minute.
- **You can't steer a build in the cloud.** You can watch and cancel it.
  Where it would ask you something, it stops and reports.
- **A build's pull request gets two rounds of automated review**
  ([`pr-review.rounds`](../reference/config/pr-review.md#pr-review)) and at
  most four [answers](../security/cloud-runs.md#what-a-cloud-run-is), to
  the review or to failing CI. Then it waits for you.
- **A ticket that changes a workflow file is built on your machine**
  ([A change to a workflow file](../cloud/cloud-builds.md#a-change-to-a-workflow-file)).
- **A session reaches only the npm registry and the hosts you list,**
  under [`cloud.allowed-hosts`](../reference/config/cloud.md#cloudallowed-hosts), with no
  Docker and no Git LFS
  ([What a session can use](../cloud/cloud-builds.md#what-a-session-can-use)).
- **On your personal account, a build's commits aren't signed,** so a
  repository that requires signed commits can't merge its pull request
  until you sign them yourself.
- **In a public repository, anyone signed in to the code host can download
  what a run read,** including the ticket, for a day. Leave builds in the
  cloud off there if your tickets or a preset you follow are private.

## Website review

- **It can't see a page behind a sign-in**
  ([Automated website review](../reviews/website-review.md)).
