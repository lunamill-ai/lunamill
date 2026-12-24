# How a cloud run is contained

Every run that uses your coding agent in the cloud is three jobs, each on
a machine of its own, so the agent and a sign-in to your code host are
never on the same one.

## What a cloud run is

```mermaid
flowchart TB
    start["A build, review, answer, conflict, or dependency run starts"]
    start --> prepare["Prepare, in the cloud: no AI, has the sign-in"]
    prepare -->|"Files handed over"| session["Session, in the cloud: the AI in its sandbox, no sign-in"]
    session -->|"Files left behind"| publish["Publish, in the cloud: no AI, has the sign-in"]
    publish -->|"Checks fail"| refused["Nothing pushed, a comment says why"]
    publish -->|"Checks pass"| pr["Pushed to the pull request"]
```

| Job                                         | What it does                                                                                                                                                                                                                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Prepare](../reference/glossary.md#prepare) | Decides whether there is anything to do, ending the run when there is not, claims the ticket of a build, and hands over the code, the ticket, and what the session may read, as files                                                                                            |
| [Session](../reference/glossary.md#session) | Runs the skill on those files, in the coding agent's sandbox. Its commands reach the npm registry, the hosts you list, and nothing else                                                                                                                                          |
| [Publish](../reference/glossary.md#publish) | Checks the commits and requests the session left, makes the commits again as the organization's app where there is one, then pushes, opens the pull request, replies, and comments. It runs nothing the session wrote, and when a check fails it pushes nothing and comments why |

| Run        | What starts it                                                                                                                                   | What its session does                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Build      | The [poller](../cloud/builds-from-the-board.md#the-poller), or `lunamill build N`                                                                | Builds a ticket with `lunamill-build`                                         |
| Review     | A pull request marked ready, each push after, and a change of its base branch, with [`pr-review`](../reference/config/pr-review.md#pr-review) on | Reads the pull request, and leaves findings and a verdict for Publish to post |
| Answer     | CI failing or the review asking for changes, on a pull request a build in the cloud opened, or a review you submit                               | Works what is open with `lunamill-address-review`                             |
| Conflict   | A push to your default branch, and nightly, for each pull request that conflicts                                                                 | Merges your default branch in, with `lunamill-resolve-conflicts`              |
| Dependency | Three times a day, for each pull request a dependency bot has open                                                                               | Moves it toward merged, with `lunamill-deps`                                  |

A review posts as `github-actions`, and every other run as a build does.
[Risks that remain](risks.md#in-the-cloud) says what a hijacked session
could still do.

**A run remembers nothing.** The ticket, the pull request, and its
threads are its memory, and it reads only what Prepare handed over: up to
20 tickets its ticket names, and for a Conflict, up to 30 pull requests
merged since its branch left.

**What a session asks for is done after it ends.** A `lunamill` command
that would write prints `Asked:` and is kept. Publish does only these,
and only on the run's own ticket and pull request:

- Comment, edit the ticket, and stop or end the work on it.
- Open one draft pull request, from a build, that closes only the run's
  own ticket.
- Reply to and resolve review threads, and ask for review again.
- List a [follow-up](../workflow/follow-ups.md) in the pull request, from
  a build or an answer.
- Note a [correction](../workflow/corrections.md), from a build or an
  answer.
- Open a ticket, from a Conflict or a Dependency run.

Anything else, such as a label or a merge, is refused with the reason. A
session hands over at most 20 MB of commits.

**After it pushes, Publish waits up to an hour for CI,** then marks a
draft ready, which starts the review. When CI fails or the review asks
for changes, the next answer starts by itself, for two rounds of review
([`pr-review.rounds`](../reference/config/pr-review.md#pr-review)) and four
answers at most:

```text
This waits for a person: it has had 4 answers. What is still open is in its checks and threads.
```

A pull request from a fork starts no run, and neither does one into a
branch other than your default branch, whose verdict waits for a person
once it is marked ready.

A round of review in the cloud is slow: each answer is a new run on new
machines, which installs everything again.

## What each job holds

| Job     | AI in it                    | What it holds                                                                                                                                                                                                                                            |
| ------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prepare | No                          | The organization app's key, or your build token                                                                                                                                                                                                          |
| Session | Yes, in the agent's sandbox | What pays for the session, kept from every command it runs, and your repository's own secrets, such as the one your `.npmrc` reads, which its commands can read                                                                                          |
| Publish | No                          | The app's key, or your build token. A review's Publish also holds the workflow's own token, which posts the verdict. With [usage reporting](../usage/cloud-builds.md) on, in early access, its two steps that publish also hold the key that sends usage |

No token of yours for the code host reaches the session's job. Its own
workflow token can only read packages, for the step that installs your
default branch's dependencies.

The jobs that make a token from the app's key make one that lasts an
hour, for the run's repository and the preset repositories it follows.
For a ticket's [other repositories](../workflow/across-repositories.md),
each gets one that can't push to it. A preset a pull request adds or
moves is read, to check its pin, with a token that can only read that
preset's repository.

The organization's poller, on a schedule or a
server, is the one whose token reaches every repository the app is
installed on, since it starts builds in each.
`lunamill-review.yml`, the one workflow the cloud runner runs from a pull
request's own copy, is given no secret.
