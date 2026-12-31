# Commands run for you

The commands [skills](glossary.md#skill), [hooks](glossary.md#hook), and
workflows run, listed so nothing Lunamill does
is hidden. The ones you run are in [Commands](cli.md).

A command still to come is marked **Planned** in a State column; every
other is built. [What is built](../developing.md#what-is-built) lists the
parts.

## Tickets

Skills reach tickets only through these. Each exits non-zero when it can't
reach the ticket system, so a failed read is never an empty answer, and
`edit`, `comment`, and `open` refuse a bare tag-like `<word>`, which the
ticket system would swallow. N is the ticket's key, such as `12`
([GitHub Issues](../integrations/github-issues.md#what-lunamill-can-and-cannot-do-there)).

| Command                                                     | What it does                                                                                                                                                                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lunamill ticket view N`                                    | Prints N's title, state, labels, body, and comments. `--field NAME` prints one, and `--json` all                                                                                                                               |
| `lunamill ticket answers N`                                 | Prints each comment on N by someone who can write to the repository, other than Lunamill's own                                                                                                                                 |
| `lunamill ticket list`                                      | Lists the open tickets. `--label LABEL` and `--title "TITLE"` narrow it, and `--json` prints it all                                                                                                                            |
| `lunamill ticket edit N [--title TITLE] [--body-file FILE]` | Replaces N's title, body, or both                                                                                                                                                                                              |
| `lunamill ticket comment N --body-file FILE`                | Comments on N and prints the comment's ID. `--attach FILE` adds an image, as it does to `edit`                                                                                                                                 |
| `lunamill ticket open --title TITLE --body-file FILE`       | Opens a ticket with the lunamill label, and `--label LABEL`                                                                                                                                                                    |
| `lunamill ticket label N --add LABEL`                       | Adds a label, or `--remove LABEL` takes one off, but never `verdict-override` or `policy-override`. `--was-removed LABEL` prints `yes` or `no`                                                                                 |
| `lunamill ticket link N`                                    | Prints the text that makes a merged pull request close N, such as "Closes #12", or with `--part`, "Part of #4"                                                                                                                 |
| `lunamill ticket branch N`                                  | Prints the branch a build of N pushes, from [`code-host.branch-name`](config/code-host.md#code-host)                                                                                                                           |
| `lunamill ticket blockers N`                                | Lists the tickets N waits on, and whether each is open                                                                                                                                                                         |
| `lunamill ticket block N --by M`                            | Records that N waits on M. `ticket unblock N --by M` removes it                                                                                                                                                                |
| `lunamill ticket repositories N`                            | Prints the repositories N names, each ✓ set up or ✗ with what to do. `--set` and `--add` record them, and `--after` orders their merges ([Changing the list](../workflow/across-repositories.md#changing-the-list))            |
| `lunamill workspace N`                                      | Clones N's other repositories under `~/.local/share/lunamill/work/`. `--remove` removes them, but not unpushed work                                                                                                            |
| `lunamill ticket supports GROUP`                            | Prints `yes` or `no` for `board`, `blockers`, `label-history`, or `attachments`                                                                                                                                                |
| `lunamill ticket claim N`                                   | [Claims](glossary.md#claim) N for this [session](glossary.md#session): `claimed`, `held by`, or `blocked by`. `ticket still-live N` says whether it still holds it                                                             |
| `lunamill ticket adopt N...`                                | Adds the lunamill label to each ticket, or every open one with `--all-open`                                                                                                                                                    |
| `lunamill ticket stop N "reason"`                           | Releases N and says why                                                                                                                                                                                                        |
| `lunamill ticket end N`                                     | Releases the claim unless an open pull request links N                                                                                                                                                                         |
| `lunamill ticket next COUNT`                                | Prints the next COUNT tickets in Backlog that wait on no open ticket, in the board's order, and those it passed over                                                                                                           |
| `lunamill ticket refining N...`                             | Marks N as being refined. With several, marks each that can join, and says why another can't. `ticket waiting N` marks it waiting on your reply                                                                                |
| `lunamill ticket refined N`                                 | Marks N refined, or prints `missing:` for each section a build reads that it lacks. `--check` posts nothing                                                                                                                    |
| `lunamill ticket ready N`                                   | Moves N to Ready when you ask                                                                                                                                                                                                  |
| `lunamill ticket cost N`                                    | Notes what this session has spent on N                                                                                                                                                                                         |
| `lunamill follow-up "TITLE" "WHAT IS WRONG"`                | Lists a [follow-up](../workflow/follow-ups.md) in this branch's pull request, three at most                                                                                                                                    |
| `lunamill pr follow-ups --event FILE`                       | Opens a ticket for each follow-up ticked when the pull request merged                                                                                                                                                          |
| `lunamill corrections add [N] [--same-as K] "WHAT"`         | Notes a [correction](../workflow/corrections.md) on N, or with no N on the ticket or pull request the session works on. At the third note about one problem in a session, it tells the session to stop and change its approach |

A command that records something on a ticket then starts the
[board sync](glossary.md#board-sync). When it can't, it says so and exits
0, and the sync's nightly run catches up:

```text
? the board updates at the nightly sync: couldn't start the board sync (HTTP 403: Resource not accessible by integration)
```

## Pull requests

These go to the code host.

| Command                                           | What it does                                                                                                                                                                                 |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lunamill pr state [N]`                           | What stands between N and a merge: checks, review, threads, and conflict                                                                                                                     |
| `lunamill pr threads N`                           | The unresolved review threads. `--all` adds the resolved ones                                                                                                                                |
| `lunamill pr reply N COMMENT --body-file FILE`    | Replies on a thread                                                                                                                                                                          |
| `lunamill pr resolve N COMMENT`                   | Resolves a thread                                                                                                                                                                            |
| `lunamill pr closes N`                            | The tickets N closes                                                                                                                                                                         |
| `lunamill pr cost N [--stage build\|answer]`      | Notes what this session spent on N, under the build stage, or with `--stage answer` under the stage a cloud run that answers a review uses, for a session working N's review on your machine |
| `lunamill pr for-branch BRANCH`                   | The newest pull request from BRANCH: `#N open`, `merged`, `closed`, or `none`                                                                                                                |
| `lunamill pr wait-checks N`                       | Waits for CI on the pushed commit, but not Lunamill's own jobs: `success`, `failure:` and what failed, or `no checks`                                                                        |
| `lunamill pr ready N`                             | Marks a draft ready, unless `commit.gpgsign` is on and a commit isn't verified                                                                                                               |
| `lunamill pr draft N`                             | Leaves a draft for its owner to mark ready, so its ticket shows "Waiting on you"                                                                                                             |
| `lunamill pr comments N`                          | N's comments. `--author`, `--contains`, and `--from-approvers` narrow them, and `--json` prints them whole                                                                                   |
| `lunamill pr comment N --body-file FILE`          | Posts a comment and prints its ID. `pr comment-view ID` prints one                                                                                                                           |
| `lunamill pr label N --add LABEL`                 | Adds or removes a label, never `verdict-override` or `policy-override`                                                                                                                       |
| `lunamill pr watch N --release`                   | Stops watching N                                                                                                                                                                             |
| `lunamill pr review-pending N REVIEW`             | Exits 0 when an approver's review has something to answer                                                                                                                                    |
| `lunamill pr conflicts`                           | The pull requests the conflict run takes; exits 1 when none                                                                                                                                  |
| `lunamill pr open --title TITLE --body-file FILE` | Opens a draft pull request, or a ready one with `--ready`. `--draft` leaves it for its owner to mark ready, `--base BRANCH` names another base, and `--ticket KEY` the ticket it builds      |
| `lunamill pr ticket N KEY\|--none`                | States which ticket N builds, or that it builds none, for app.lunamill.ai                                                                                                                    |
| `lunamill pr view N --field FIELD`                | Prints `head`, `branch`, `base`, `title`, `body`, `state`, or `mergeable`                                                                                                                    |
| `lunamill pr review N REVIEW`                     | One review and its comments, as JSON                                                                                                                                                         |
| `lunamill pr push`                                | Pushes this branch, never the default branch. In the cloud, hands its commits over                                                                                                           |
| `lunamill pr pull`                                | Merges the remote's commits on this branch                                                                                                                                                   |
| `lunamill pr unverified N`                        | N's commits the code host doesn't show as signed, and why                                                                                                                                    |
| `lunamill pr uncovered [BASE] [LCOV]`             | The changed lines no test covers: `MISS` for a line no test ran, `PART` for a branch never taken. `BASE` defaults to the default branch on your remote, and `LCOV` to `coverage/lcov.info`   |
| `lunamill pr failed N`                            | Each failed job on N's last commit, with its log's last 200 lines                                                                                                                            |
| `lunamill pr review-again N`                      | Asks for a fresh review of N's last commit                                                                                                                                                   |
| `lunamill deps`                                   | The open dependency pull requests and what each needs. `--any` exits 1 when there are none                                                                                                   |

**In the cloud,** these and the ticket commands work from what was handed
over: a read answers from it, and a write prints `Asked:` and is done after
the session ends
([What a cloud run is](../security/cloud-runs.md#what-a-cloud-run-is)).

## Workflows and hooks

| Command                                           | What it does                                                                                                                                                                                                    | State |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `lunamill board collect`                          | The board sync's first step: posts the comments a closed pull request or the nightly run needs                                                                                                                  | Built |
| `lunamill board apply`                            | Its second, the only one with the board's token: sets each ticket's column and fields                                                                                                                           | Built |
| `lunamill board --dry-run`                        | Prints what the sync would set, writing nothing                                                                                                                                                                 | Built |
| `lunamill merge-policy N`                         | Decides whether N may merge without you, and why                                                                                                                                                                | Built |
| `lunamill review verdict`                         | Posts the "Review verdict" status                                                                                                                                                                               | Built |
| `lunamill approval-policies prepare DIR`          | Runs the [approval policies](../reviews/approval-policies.md) in jobs of their own, with `agent`, `status`, `kept`, `approve`, and a step for each policy's command                                             | Built |
| `lunamill poller`                                 | On your server, starts a build for each Ready ticket ([The poller](../cloud/builds-from-the-board.md#the-poller))                                                                                               | Built |
| `lunamill poller --once`                          | One pass of the poller, in its job                                                                                                                                                                              | Built |
| `lunamill poller --once --preset FILE`            | One pass for an organization, in its `lunamill-config` repository                                                                                                                                               | Built |
| `lunamill session ready KIND ID [REVIEW]`         | Decides whether a [cloud run's](glossary.md#cloud-run) session runs ([With a part off](../integrations/github-actions.md#with-a-part-off))                                                                      | Built |
| `lunamill session prepare KIND ID`                | Writes the files the session works from                                                                                                                                                                         | Built |
| `lunamill session run`                            | Runs the coding agent in its sandbox                                                                                                                                                                            | Built |
| `lunamill session publish`                        | Checks what the session left and does it                                                                                                                                                                        | Built |
| `lunamill session next PULL`                      | Starts the next [answer](glossary.md#answer), or says it waits for a person                                                                                                                                     | Built |
| `lunamill session each conflict\|dependency`      | Starts a run for each pull request that conflicts, or the dependency bot opened                                                                                                                                 | Built |
| `lunamill session repositories`                   | Prints the repositories an organization's token is for                                                                                                                                                          | Built |
| `lunamill session token`                          | Signs in with an hour's token from an organization's app ([Who a cloud session acts as](../integrations/github-actions.md#who-a-cloud-session-acts-as))                                                         | Built |
| `lunamill sync --check --against COMMIT --public` | Runs "Lunamill files in step"                                                                                                                                                                                   | Built |
| `lunamill enroll`                                 | Makes "Review verdict", and "Approval policies" when you have one, required before a merge                                                                                                                      | Built |
| `lunamill update --pull-requests`                 | The update job ([Updating](../maintain/updating.md#what-happens))                                                                                                                                               | Built |
| `lunamill guard`                                  | A hook before each command, running the [guards](glossary.md#guard) below                                                                                                                                       | Built |
| `lunamill guard commit`                           | Blocks committing or pushing to the default branch, a force push, a commit while [`commands.before-commit`](config/commands.md#commandsbefore-commit) fails, and adding `verdict-override` or `policy-override` | Built |
| `lunamill guard ticket-text`                      | Refuses ticket text with a bare `<tag>`                                                                                                                                                                         | Built |
| `lunamill guard credentials`                      | Refuses reading Lunamill's credentials file                                                                                                                                                                     | Built |
| `lunamill guard reader`                           | Refuses a write to a ticket or a pull request by a [ticket's reader](../workflow/refine.md#several-tickets-at-once)                                                                                             | Built |
| `lunamill guard agent`                            | A hook before an agent starts, which ties a reader to its ticket and refuses one that names none                                                                                                                | Built |
| `lunamill reviewers start`                        | A hook that records a reviewer's run, for its cost, with `reviewers stop`                                                                                                                                       | Built |
| `lunamill session-start`                          | A hook that shows unfinished branches and each ticket's state, and brings a worktree session's main checkout up to date                                                                                         | Built |
| `lunamill skill end NAME`                         | Run on a skill's last command, marks where skill NAME ended for [usage reporting](../usage/what-is-sent.md#marking-where-your-skill-ends), and prints `ended NAME`                                              | Built |
| `lunamill session-end`                            | Run by the coding agent's hook when a session ends: sends what the session did after its last command                                                                                                           | Built |
