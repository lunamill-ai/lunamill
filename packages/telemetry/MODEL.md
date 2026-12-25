# The telemetry model

**Approved by the owner, 2026-12-02. Nothing in sections 5 and 6 is built
yet.** Sections 1 to 4 say what is true today, each claim with where it
comes from. Section 5 holds the rules, section 6 the decisions, and
section 7 the checks run for them.

A claim marked **doc** quotes the page linked under Sources. One marked
**live** was run on the date given. One marked **code** names the file. A
claim with none of the three does not belong here.

## 1. What telemetry is for

app.lunamill.ai answers four questions for a team:

1. **What did each ticket cost, and what in it cost the money?** By stage,
   skill, agent, and model (lunamill.ai#23, #45, #46).
2. **How long did agents work on it?**
3. **Is it done, and which pull requests built it?** (lunamill.ai#36, #37)
4. **Where did the time from spec to merge go?** Agents working, CI,
   waiting on the owner, and waiting to start (lunamill.ai#45, #47).

It has to hold whether a session runs on a person's machine or in the
cloud, for GitHub today and Jira later. lunamill.ai is given no access to
a customer's GitHub, board, or ticket system: everything it knows was sent
to it by Lunamill, running where the customer's own sign-in or tokens
already are. An event holds IDs, numbers,
times, and the names of models, stages, skills, and agents. It never holds
code, diffs, prompts, transcripts, ticket or pull request text, file
paths, or branch names. With no key, nothing is read and nothing is sent.

## 2. The facts, and who holds each

Three parties keep a record. Every fact telemetry needs is in one of them.

### Claude Code holds what a session did

| Fact                                                  | Where it is recorded                                                                                         | Kept                 | Sent today                                                                                                                       | Read by the app today |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Each model request: model, tokens by kind, cost, time | The session's transcripts; Claude Code's own telemetry export; a headless run's final result, as totals only | 30 days, transcripts | `session.request`: one for each request, with the request's own ID, by a cost-note command, when the session ends, or by Publish | Yes                   |
| Working time                                          | Worked out from the transcripts' entry times, by Lunamill's own rule; Claude Code's `active_time` counter    | 30 days              | `session.working`: one for each stretch, with the same sends                                                                     | Yes                   |
| Which skill or agent made a request                   | The transcripts; the export's `skill.name` and `agent.name`                                                  | 30 days              | `run.started` and `run.ended` for each skill's and agent's run, and each request's `agent`                                       | No                    |

### Lunamill holds what the work was for

| Fact                                                               | Where it is recorded                                                                            | Kept            | Sent today                                                                                                          | Read by the app today             |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Which ticket, pull request, and stage a session works, from when   | The command that says so; the ticket's marker comments; the session's clock file on the machine | No stated limit | `session.work`: one for each window a command closed; `ticket.status`; `pr.ticket`                                  | The envelope and `pr.ticket`: yes |
| Which ticket an agent works for, in a session that refines several | A hook that runs before the agent starts, in a file beside the session's clock                  | No stated limit | The agent's own `session.work`, under a session ID of its own, which its requests, working time, and runs carry too | Yes, as any session's             |
| A cloud run's kind, start, and end                                 | The Session job and Publish                                                                     | The run's logs  | `stage.ended`; its start is not sent                                                                                | No                                |

### GitHub holds what happened to the ticket and the pull request

| Fact                                                   | Where it is recorded                       | Kept                    | Sent today                                                                                                                                                                                                                                                           | Read by the app today |
| ------------------------------------------------------ | ------------------------------------------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| A ticket closed or reopened                            | The issue                                  | No stated limit         | `ticket.state`, by a job that re-reads 180 days                                                                                                                                                                                                                      | Yes                   |
| A pull request opened, ready, draft, merged, or closed | The pull request and its timeline          | No stated limit         | `pr.state`, read from the timeline by the Report job and by a session's commands                                                                                                                                                                                     | Yes                   |
| Checks and statuses, with their times                  | Check runs, workflow runs, commit statuses | 90 days by default (A7) | `ci.run`, one per workflow run's attempt, read with the pull request, the runs on commits a force push replaced among them (A19). Check runs and statuses are not sent: no wait is read from one, and a status's earlier states take a request for each commit (A21) | Yes                   |
| A card's moves on the board                            | The issue's timeline, in GraphQL only      | No stated limit         | `ticket.status` `ready`, read by the board sync's job and by `lunamill ticket ready`                                                                                                                                                                                 | Yes                   |
| Reviews                                                | The pull request's reviews                 | No stated limit         | Not sent                                                                                                                                                                                                                                                             | No                    |

## 3. The constraints

### Sessions

- **S1. The transcript format is not a supported interface.** "The entry
  format is internal to Claude Code and changes between versions, so
  scripts that parse these files directly can break on any release."
  (**doc**, sessions) Every spend and working-time number Lunamill sends
  is read from those files (**code**, `src/lib/usage.mts`,
  `src/lib/active-time.mts`).
- **S2. Transcripts are deleted after 30 days by default** (**doc**, data
  usage).
- **S3. On a machine, Lunamill runs only when a session runs one of its
  commands.** Nothing of Lunamill's runs when a session just ends. Claude
  Code has hooks for it: `Stop` after each turn, though not after an
  interrupt, and `SessionEnd`, with 1.5 seconds to finish. Both get the
  session's ID and its transcript's path (**doc**, hooks). `SessionEnd`
  ran when a headless session, busy in a command, was stopped by SIGTERM,
  SIGINT, or SIGHUP, and did not run on SIGKILL. Only the SIGINT run
  printed a result (**live**, 2026-12-02). A cloud session runs with every
  hook off (**code**, `src/agent/claude-code-session.mts`).
- **S4. In the cloud, the session has no network and no key.** The
  Session job reads what it left, and Publish sends (**code**,
  `src/session-run.mts`, `src/telemetry/publish.mts`). A run stopped with
  SIGTERM "records no result" (**doc**, headless).
- **S5. Claude Code exports each request itself.** With its telemetry on,
  a headless run on Claude Code 2.1.310 sent one `api_request` event per
  request, with the request's ID, model, cost, and token counts, cache
  writes split into five-minute and one-hour kinds, and `skill.name` on
  the request a skill made. It also sent an `active_time` counter
  (**live**, 2026-12-02). Its limits:
  - An agent a repository defines is named `"custom"` (**live**,
    2026-12-02), and the docs say a third-party plugin's skill is named
    `"third-party"` (**doc**, monitoring). With `OTEL_LOG_TOOL_DETAILS=1`
    the agent's own name is sent, and so is each tool's input, such as a
    command or a file path (**live**, 2026-12-02).
  - It sends to an HTTP endpoint. The console exporter printed nothing in
    a headless run (**live**, 2026-12-02).
  - It carries account fields, and a prompt's text arrives as
    `<REDACTED>` (**live**, 2026-12-02). Whatever receives it forwards
    only what the schema lists.
  - It ran with a cloud session's own flags and settings, under the
    session ID Lunamill passes, with the sandbox itself left out: the
    machine it ran on has no bubblewrap. The sandbox confines the commands
    a session runs, not Claude Code's own process (**live**, 2026-12-02;
    **code**, `src/agent/claude-code-session.mts`). Whether a sandboxed
    command can reach the receiver, and so forge usage, is **not tried.**
- **S6. A headless run's own totals are estimates.** "`total_cost_usd`
  and `costUSD` fields are client-side estimates, not authoritative
  billing data." (**doc**, cost tracking)
- **S7. A hook that returns at once may leave a process running,** and a
  slow one is cut off about 2 seconds in (**live**, 2026-12-02, Claude
  Code 2.1.310, headless, Linux). When a session ends, the hook's input,
  on standard input, holds `transcript_path`, and the transcript's file
  name is the session's ID (**live**, 2026-12-02, Claude Code 2.1.310).
- **S8. A transcript holds several copies of a request,** and a request
  may have no request ID (**live**, 2026-12-02, Claude Code 2.1.332).
- **S9. A small headless session's transcript and Claude Code's own
  totals match exactly** (**live**, 2026-12-02, Claude Code 2.1.310). So
  do those of a session that ran an agent, with the agent's transcript
  added in: 10 tokens in, 412 out, 111,469 read from the cache, and
  55,472 written to it, by both counts. The totals are the `modelUsage`
  of the session's answer. Its `usage` field held less, 4 in and 35 out,
  so it is not the one to compare. The session recorded as
  `fixtures/session/`, which ran a skill and an agent, matches too: 14
  in, 561 out, 189,018 read, and 49,986 written (**live**, 2026-12-02,
  Claude Code 2.1.310).
- **S10. Claude Code writes a skill's name on a request itself,** as
  `attributionSkill`, and that lasts only until the next message a person
  types: in one build, the 198 requests after a one-line answer carried
  no skill (**live**, 2026-12-02, Claude Code 2.1.332). So it does not
  replace reading where a skill starts and ends.
- **S11. A resumed session keeps its ID and its transcript.** A forked
  one gets a new ID and a transcript that repeats the earlier requests,
  with the same request IDs (**live**, 2026-12-02, Claude Code 2.1.310).
- **S12. Claude Code writes the ID of the `Agent` call that started an
  agent beside the agent's transcript,** as `toolUseId` in its
  `.meta.json` (**live**, 2026-12-02, Claude Code 2.1.334).
- **S13. A skill a person types is a `user` entry** holding
  `<command-name>/NAME</command-name>`, and the next entry starts
  `Base directory for this skill:` (a local transcript, Claude Code
  2.1.325).
- **S14. A plugin installed from a marketplace** is in
  `plugins/cache/MARKETPLACE/PLUGIN/VERSION/` in the coding agent's
  config folder, and `plugins/installed_plugins.json` lists it as
  `PLUGIN@MARKETPLACE` with that folder. Its skill is called as
  `plugin:skill` and its `Base directory for this skill:` entry holds
  that folder. Its agent's `.meta.json` has `agentType` `plugin:agent`
  and `isBuiltIn` false (**live**, 2026-12-02, Claude Code 2.1.310:
  installed into a scratch config folder, then loaded from that folder
  with `--plugin-dir`).

- **S15. A hook can tie an agent to a ticket before it starts.** A
  `PreToolUse` hook on the tool that starts an agent gets `session_id`,
  `tool_use_id`, and `tool_input` with `subagent_type`, `prompt`, and
  `description`, and can refuse the start, with the session seeing why. Its
  `tool_use_id` is the `toolUseId` of S12 (**live**, 2026-12-20, Claude Code
  2.1.310). The tool is `Agent`, and was `Task` before Claude Code 2.1.63
  (**doc**, sub-agents).
- **S16. When an agent starts, nothing yet says which call started it.**
  `SubagentStart` gets `agent_id` and `agent_type` alone, and the agent's
  `.meta.json` is not there yet. `SubagentStop` gets
  `agent_transcript_path`, beside which it then is (**live**, 2026-12-20,
  Claude Code 2.1.310).
- **S17. An agent runs under its session's ID,** in
  `CLAUDE_CODE_SESSION_ID`, so its commands and its session's look the same.
  A `PreToolUse` hook on a command an agent runs gets the agent's `agent_id`
  and `agent_type` (**live**, 2026-12-20, Claude Code 2.1.310).
- **S18. A session can carry on with an agent it started,** which keeps what
  it read (**doc**, sub-agents). The later requests are in the same
  transcript.

### GitHub Actions, in the customer's repository

- **A1. No workflow starts when GitHub Actions' own checks finish.** "To
  prevent recursive workflows, this event does not trigger workflows if
  the check suite was created by GitHub Actions." (**doc**, workflow
  events)
- **A2. No workflow starts when a card moves.** `projects_v2_item` is not
  among the events that trigger workflows (**doc**, workflow events).
- **A3. The workflow's own token cannot see a board.** "`GITHUB_TOKEN` is
  scoped to the repository level and cannot access projects." (**doc**,
  automating projects) A workflow's token got no moves back for an issue
  on an organization's board, where an owner's token got both (**live**,
  2026-12-02). A token that cannot see a board gets an empty list back,
  with no error (**live**, 2026-12-02): a reader cannot tell "no moves"
  from "a board it cannot see" by the answer alone.
- **A4. That token gets 1,000 requests an hour for the repository,**
  shared with every other job, the verdict and the merge policy among
  them (**doc**, rate limits). In one run, in an organization on the
  Team plan, GitHub's own rate limit read-out gave that token 5,000 an
  hour (**live**, 2026-12-02). Which of the two holds is not settled, and
  a design counts on the 1,000.
- **A5. On a review, a checkout with no `ref` takes the pull request's
  code,** `refs/pull/N/merge` (**doc**, workflow events). A job that
  holds a key pins its checkout to the default branch.
- **A6. Every run is the customer's runner time, and every new trigger or
  job changes the workflow file in every repository** (**code**,
  `src/workflow-files.mts`, `.github/workflows/run.yml`).
- **A7. Checks, workflow runs, and commit statuses are deleted after 90
  days by default,** since 2026-10-01, and a repository may set less
  (**doc**, Actions settings). A fact read from them is read within that
  time or lost.
- **A8. The customer's own GitHub App is already in the tickets jobs and
  the poller.** `lunamill init --org` registers it, and its key is the
  organization's secret. The App may read and write the organization's
  boards, issues, and pull requests, and read checks (**code**,
  `src/code-host/github-app.mts`). Each job asks it for less: the board
  sync's token is for the organization's boards and issues alone, and the
  poller's reads no checks (**code**, `.github/workflows/run-tickets.yml`,
  `poller.yml`). With no App, the board sync holds the board's own token.
  A job that reads pull requests and checks either asks the App for
  them, at 5,000 requests an hour or more, or uses the workflow's own
  token (A4), which read a pull request's ready and draft history and
  its checks' and statuses' times (**live**, 2026-12-02). A token made
  from an App that `lunamill init --org` registered, asked for boards and
  issues alone as the board sync asks, read both moves of a card on the
  organization's board, at 5,000 requests an hour. It got none back for
  a card on a board a user owns (**live**, 2026-12-02).
- **A9. A pull request's events already start a run.** Opened, reopened,
  closed, marked ready, and made a draft each start the tickets jobs, and
  each starts "Report", which closed alone started before #175 (**code**,
  `.github/workflows/run.yml`, `run-tickets.yml`). In this repository's
  last seven such runs, that job finished 43 to 78 seconds after the pull
  request closed, and itself ran 10 to 26 seconds (**live**, 2026-12-02).
  Every repository's file also starts a run at 01:00, 07:00, 09:00,
  13:00, and 19:00 UTC (**code**, `src/workflow-files.mts`).
- **A10. A workflow can start when another workflow's run completes.**
  `workflow_run` "occurs when a workflow run is requested or completed",
  and "will only trigger a workflow run if the workflow file exists on
  the default branch" (**doc**, workflow events). Nothing of Lunamill's
  uses it today.
- **A11. GraphQL gives a workflow's token 1,000 points an hour,** shared
  with the repository's other jobs: "For GITHUB_TOKEN in GitHub Actions
  workflows: 1,000 points per hour per repository." A request GitHub
  takes more than 10 seconds over is ended: "If GitHub takes more than 10
  seconds to process an API request, GitHub will terminate the request."
  (**doc**, GraphQL rate limits)
- **A12. REST gives it 1,000 requests an hour:** "The rate limit for
  GITHUB_TOKEN is 1,000 requests per hour per repository." (**doc**, REST
  rate limits)
- **A13. What the reads cost.** One pull request's history cost 1 point,
  and ten about 3. Ten took under 3 seconds, 20 took 7, and 30 ran into
  the 10-second limit, so ten to a request is the most that answers in
  time (**live**, 2026-12-02, with a person's sign-in; one pull request
  cost a workflow's token 1 point too).
- **A14. A workflow run's list of pull requests can be empty,** in 100
  runs read, so a run is matched to its pull request by the commit it ran
  on (**live**, 2026-12-02).
- **A15. A scheduled run may be dropped:** under load "some queued jobs
  may be dropped" (**doc**, workflow events). A read that re-sends its
  whole window, with an ID made from each fact, loses nothing to one.
- **A16. What a workflow's token reads with read access to pull requests
  and to workflow runs:** a pull request's whole timeline, each entry
  with its time; the repository's pull requests, newest change first; and
  the workflow runs, with each earlier attempt of a run that was run
  again. Without the access, each read fails with "Resource not
  accessible by integration". GitHub's search instead answers with an
  empty list and no error, so pull requests are listed from the
  repository and never by search. A merge writes a closed entry beside
  its merged one, at the same moment (**live**, 2026-12-02).
- **A17. A filtered list of workflow runs stops at 1,000,** with no
  error: "This endpoint will return up to 1,000 results for each search
  when using the following parameters: actor, branch, check_suite_id,
  created, event, head_sha, status" (**doc**, list workflow runs for a
  repository). This repository had 2,024 runs created in 14 days, and the
  eleventh page of a list since then came back empty, so runs are listed
  one day at a time (**live**, 2026-12-02).
- **A18. A job with read access to workflow runs can read a file another
  run kept,** for 90 days by default (**live**, 2026-12-02).
- **A19. A force push takes a commit out of a pull request's list of
  commits,** and GitHub still lists the workflow runs on it under the
  branch, each with an empty list of pull requests (**live**, 2026-12-24,
  on #222). So a run is matched by its branch and the time the pull
  request was open, and by its commit (A14) where that does not match
  (**code**, `src/telemetry/pulls.mts`).
- **A20. On a draft, Lunamill's own `Review verdict` and `Approval
policies` statuses stay pending,** so "every status passed" never holds
  for one (**live**, 2026-12-24, on #224 and #203).
- **A21. GitHub's GraphQL API gives a status's newest state alone.** Its
  earlier states are in the REST API, one commit to a request (**live**,
  2026-12-24).
- **A22. A pull request that merges itself merges soon after CI passes:**
  8 and 60 seconds after, on two pull requests (**live**, 2026-12-24).

### GitHub Apps and webhooks

What an App of lunamill.ai's own could receive and read. Section 5's R10
rules that App out. W4 is what any App installation's token can read,
the customer's own included (A8).

- **W1. An App can subscribe to pull requests, reviews, issues, check
  runs, check suites, and workflow runs** (**doc**, webhook events). It
  receives `check_suite` `completed` for a suite GitHub Actions created:
  in a scratch repository, 2 seconds after the suite finished (**live**,
  2026-12-02).
- **W2. Card moves on an organization's board reach an App, in public
  preview.** An App subscribed to `projects_v2_item` received each Status
  change about a second after it, with the old and the new option's name
  and ID in `changes.field_value.from` and `to`. The payload names the
  issue by its node ID, not its number (**live**, 2026-12-02). A board a
  user owns sends no webhook, and the REST API refuses an App's token for
  it (**doc**, webhook events, projects).
- **W3. A webhook can be lost.** "GitHub does not automatically redeliver
  failed webhook deliveries." A delivery can be asked for again for 3
  days, order is not kept, and a server has 10 seconds to answer (**doc**,
  failed deliveries, troubleshooting). In the scratch repository a
  merge's `pull_request` `closed` arrived 2 seconds after it, carrying
  the pull request's title and body (**live**, 2026-12-02).
- **W4. An installation's token gets at least 5,000 requests an hour**
  (**doc**, rate limits). In one GraphQL query that cost 1 point, it read
  an organization's board and a card's Status, an issue's card moves with
  their times, and a pull request's ready, draft, and merged events. Over
  REST it read a commit's check runs with their times (**live**,
  2026-12-02).
- **W5. lunamill.ai reaches GitHub for sign-in alone,** and asks for no
  scope (**code**, lunamill.ai `apps/app/src/github.ts`).

### lunamill.ai

- **L1. An event of a type the app's copy lacks is rejected. A field it
  lacks is dropped, and no rebuild brings it back** (**code**,
  `src/schema.mts`, lunamill.ai `packages/db/src/ingest.ts`).
- **L2. An event is stored once for its ID.** The same fact under another
  ID counts twice (**code**, `ingest.ts`).
- **L3. The app reads 4 of the 15 event types:** `session.usage`,
  `session.active`, `ticket.state`, and `pr.ticket`. It discards
  `pr.state`, and reads nothing inside `stage.started`, `stage.ended`,
  `ticket.status`, or `ci.result`. Its copy of the schema lacks
  `session.request`, `session.working`, `session.work`, `run.started`,
  and `run.ended` until #171's part there syncs it, and rejects them
  until then (L1) (**code**, lunamill.ai `packages/db/src/rollup.ts`).
- **L4. The app takes `at` as when the thing happened.** All of a
  window's spend lands on the UTC day of its event's `at` (**code**,
  `rollup.ts`).
- **L5. Every rollup can be rebuilt from the stored events,** which are
  never changed. A dashboard's events are deleted only all at once, with
  every rollup made from them (**code**, lunamill.ai `packages/db/src/rollup.ts`,
  `packages/db/src/deletion.ts`, migrations 001 and 015).
- **L6. Nothing compares the app's numbers with another source**
  (**code**: no such test or job in either repository).
- **L7. The app deploys its copy of the schema before a Lunamill release
  that sends something new** (**code**, lunamill.ai
  `scripts/sync-telemetry.sh`).

## 4. What is wrong today

1. **A fact GitHub holds is sent only if a session's command runs near
   it.** A merge is sent by `lunamill pr watch`, a move to Ready by
   `lunamill ticket ready`, and CI's result by `lunamill pr wait-checks`.
   With no session there, the fact is never sent. lunamill.ai#36,
   lunamill.ai#37, and #175 are this one defect.
2. **Most events get a random ID.** A fact sent twice, by a second run or
   a second sender, counts twice (L2). Only `ticket.state` has an ID made
   from its fact.
3. **`at` means "sent" on most events and "happened" on one,** and the
   app reads every one as "happened" (L4).
4. **Usage is sent as a window's totals, at a checkpoint.**
   - What a session does after its last checkpoint is never sent.
   - Which ticket, pull request, and stage the spend belongs to is fixed
     when it is sent. Getting it wrong meant SQL against production
     (lunamill.ai#37).
5. **The session half stands on an internal file format** (S1), with
   nothing checking its numbers against Claude Code's own.
6. **There is no audit** (L6). Every defect so far was found by a person
   looking at the dashboard.
7. **Seven event types are sent that nothing reads** (L3), while the
   app's open tickets wait on Lunamill tickets, and those on the app's.

## 5. The rules

- **R1. One record for each fact.** Section 2 names it. A fact is sent by
  reading its record, never because a command happened to run. A command
  that knows a fact may send it at once, as the same fact.
- **R2. An event's ID is made from its fact.** The same fact has the same
  ID whoever sends it and however often.
- **R3. `at` is when it happened.** A fact that spans time carries its
  start and its end.
- **R4. Every sender can run again and lose nothing.** Each says how far
  back it re-reads, inside what its record keeps (S2, A7).
- **R5. What work was for is its own fact.** Usage is sent with its
  session and its time. "This session worked this ticket, pull request,
  and stage, from this time" is sent beside it, and the app joins them.
  Changing what work was for is then one corrected fact, not surgery.
  This rule rests on decision D3.
- **R6. A new source's fields are dropped unless the schema lists them,**
  as today.
- **R7. An audit exists.** For a repository and a period, it reads the
  records again and compares them with what the app holds.
- **R8. No event without a reader.** An event type ships with the rollup
  that reads it, and one fixture tests both.
- **R9. A ticket rests on no platform fact that is not in section 3,**
  with its source.
- **R10. lunamill.ai holds no access to a customer's systems.** No GitHub
  App of its own on their organization, no app in their ticket system,
  and no token of theirs. Every fact is sent to it by Lunamill, running
  where the customer's own sign-in or tokens already are: a person's
  machine, the customer's GitHub Actions, or a poller the customer hosts.
- **R11. A fact a ticket system or a code host holds is read through its
  adapter.** A new ticket system adds its adapter's reads, and is meant to
  add no sender, no event type, and no change to lunamill.ai. The table
  says where that is not yet shown.

  | Fact                                                   | GitHub Issues with GitHub                                                                                                                                                                                                                                                                                    | Jira with GitHub                                                                                                                            |
  | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
  | A ticket closed or reopened                            | `Tickets.states`, from the issue (**code**, `src/tickets/types.mts`)                                                                                                                                                                                                                                         | `Tickets.states`, from the issue's status. No Jira adapter exists yet (#63)                                                                 |
  | A card's moves, with their times                       | The ticket adapter, from the issue's timeline (W4). The read is on branch `175`, not merged                                                                                                                                                                                                                  | The ticket adapter, from the issue's changelog: each change's `created` time, and its `fromString` and `toString` (**doc**, Jira changelog) |
  | Which pull requests built a ticket                     | Not read from GitHub. Lunamill states it, as `pr.ticket`, when `lunamill pr open --ticket` or a cloud run opens the pull request, or when a person runs `lunamill pr ticket` (**code**, `src/pr.mts` and `src/telemetry/publish.mts`). A pull request opened any other way builds no ticket the app knows of | The same statement, so no adapter reads it                                                                                                  |
  | A pull request opened, ready, draft, merged, or closed | The code host adapter (**code**, `src/code-host/types.mts`)                                                                                                                                                                                                                                                  | The same adapter: the code host has not changed                                                                                             |
  | Checks and statuses, with their times                  | The code host adapter                                                                                                                                                                                                                                                                                        | The same adapter                                                                                                                            |
  | Reviews                                                | The code host adapter                                                                                                                                                                                                                                                                                        | The same adapter                                                                                                                            |

  Atlassian states no limit on how long a changelog is kept. A 2017
  notice says a changelog "will now return the 100 most recent items",
  without naming which API (**doc**, Jira changelog notice). Neither is
  checked against a real site.

- **R12. A reader that gets nothing back makes sure it could see the
  record.** An empty answer about a board or a repository its token
  cannot see fails the run. It is never taken as nothing to send (A3).

## 6. Decisions

### D1. Where the record is read, and when

**Decided by the owner, 2026-12-02: lunamill.ai does not read a
customer's GitHub.** His reasons: a company will not give a new AI
company access to its board, pull requests, and issues, it turns
Lunamill from something that sends into something that is read from,
and he expects a ticket system added later to need telemetry built
again.
He also decided which runs carry the re-read that takes its place:
column 1 of the table below.

Swarmia, which reads a customer's GitHub itself, asks for an App with
"issues (read-only)", "projects (read-only)", "Git contents
(read-only)", and "pull requests (read-write)" (**doc**, Swarmia). Two
others also document a collector the customer runs. DX's is "for
customers who need to keep API credentials within their network", and of
Harness's, "the authentication tokens used for these connections remain
within the user's environment" (**doc**, DX, Harness). Lunamill already
runs in the customer's environment, so it is that collector.

The re-read is Lunamill's (R10): one command that reads the ticket system
and the code host through their adapters (R11), and sends every fact
inside its window under the fact's own ID (R2, R4). It runs in the
customer's GitHub Actions with the customer's tokens (A8), and on a
person's machine with their sign-in. A command that already knows a fact
still sends it at once (R1). A card's moves are read by the step that
holds the board's token, as the owner chose in #175's build (A3, A8).

Which runs carry the re-read was the choice. Under R2 to R4 that changes
how soon a fact shows, never whether it is right: a fact read late is
sent with the time it happened.

| How soon the dashboard shows it         | With a session there                                                                                                                    | 1. In the runs a pull request already starts, and the 07:00 run                               | 2. The same, and the 01:00, 13:00, and 19:00 runs    |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| A pull request merged or closed         | At once, from `lunamill pr watch`                                                                                                       | About a minute after (A9)                                                                     | The same                                             |
| Opened, marked ready, or made a draft   | Opened and marked ready at once, from `lunamill pr open` and `lunamill pr ready`. No command sends made a draft                         | About a minute after, if the job is as quick as it is for a close (A9)                        | The same                                             |
| CI's result, and how long it took       | On a machine, at once, from `lunamill pr wait-checks`. A cloud build's Publish does not send it today: branch `175` adds that           | At the pull request's next event, for most its merge. With none, at the next 07:00 UTC run    | At the next of four runs a day                       |
| A card moved to Ready by hand           | `lunamill ticket ready` sends its own move at once                                                                                      | At the next event of any pull request in the repository. With none, at the next 07:00 UTC run | At the next of four runs a day                       |
| That a pull request waits on its owner  | Worked out by the app, as soon as the facts it reads have arrived: the pull request's states, its CI runs, and its agents' working time | The same, from the rows above                                                                 | The same                                             |
| What it adds in a customer's repository | Nothing                                                                                                                                 | One more job in runs that start today. No new run, trigger, or schedule                       | That job in three more runs a day, which start today |

What each command sends today is in `src/pr.mts`, `src/pr-watch.mts`,
and `src/ticket.mts` (**code**).

The job that sends ticket states today runs 10 to 26 seconds (A9). How
long it runs once it also reads pull requests, checks, and moves is not
measured.

A third way, a run that starts when CI completes (A10), would show a CI
result with no session waiting on it at once. It adds a trigger to the
file every repository gets (A6), and is not proposed now.

**Decided by the owner, 2026-12-02: 1,** the runs that start today.
What a person acts on, a merge, a close, or a draft
left for them, has an event that starts a run today. A merge or a close
shows about a minute later (A9), and a draft should, though only a close
is measured. On a machine, a build's CI result is sent at once by the
session that waits on it. A cloud build's shows at its merge, unless
Publish is made to send it, as branch `175` does. What is left, CI
on a commit nobody's session pushed and a card dragged to Ready, shows
at the next event, by the next 07:00 UTC run at the latest, and with its
true time either way. Nothing new starts in a
customer's repository. 2 can be added later without changing an event or
an ID.

### D2. How a session's usage is read

- **Keep the transcripts,** and add a check that fails when Claude Code
  changes their format: a real, small session whose parsed totals must
  equal Claude Code's own (S5, S6). They hold every agent's name and need
  nothing running beside the session.
- **Take Claude Code's export.** It is supported and per request (S5). It
  needs something listening on the machine or in the Session job, and
  names a repository's own agent only with tool details on, which also
  sends each tool's input to that listener.
- **Both:** the transcripts as the record, the export as the check.

**Decided by the owner, 2026-12-02: keep the transcripts as the record,
and check them against Claude Code's own numbers.** On a machine nothing listens for an export,
and a transcript is still there after a session is killed (S3). A cloud
run already has both a transcript and Claude Code's own totals, so each
run can compare them and say when they part. Two additions close what is
lost today: a `SessionEnd` hook that sends what a session did after its
last checkpoint, and a sweep, at the next Lunamill command, of sessions
that ended with no hook, inside the 30 days a transcript lasts (S2).

### D3. What a usage event is

- **A window's totals,** as today, with an ID made from the session and
  the window.
- **One event for each request,** with the request's own ID, and what the
  work was for sent apart (R5). A session that never reaches a checkpoint
  still has its spend, shown as not yet placed.

**Decided by the owner, 2026-12-02: one event for each request.** It is what makes a second
send harmless (R2) and a sweep possible (R4), and what lets a correction
to what work was for be one fact (R5). Of 17 recent sessions on one
machine, the median made 71 requests and the largest 504, so a session is
a handful of batches of 100 (**live**, 2026-12-02).

### D4. A board a user owns

**Decided by the owner, 2026-12-02: read with the board's own token,**
which the board sync on such a board already holds (A8). A person's own
sign-in, standing in for that token, read both moves of a card on a
board a user owns. An organization's App and the workflow's own token
each got none, with no error (A3) (**live**, 2026-12-02).

## 7. The checks run for these decisions

Run on 2026-12-02, the first four with a scratch GitHub App installed on
one scratch repository, its webhook pointed at an address that does not
exist, and its deliveries read from GitHub's own log. The first, second,
and fourth are of what R10 rules out. The third used the kind of token the
customer's own App makes (A8).

| Check                                                                                                                 | Result                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does an App receive `check_suite` `completed` for a run GitHub Actions made? (W1)                                     | Yes, 2 seconds after the suite finished                                                                                                                                |
| Does an App receive `projects_v2_item`, and what do `from` and `to` hold? (W2)                                        | Yes, about a second after each move. Each holds the option's ID, name, color, and description, or null                                                                 |
| Can an installation's token read an issue's card moves? (W4)                                                          | Yes, with the board, a pull request's timeline, and a commit's check runs                                                                                              |
| How long after a merge does `pull_request` `closed` arrive? (W3)                                                      | 2 seconds                                                                                                                                                              |
| Does Claude Code's export work in a cloud run, and what does it name an agent? (S5)                                   | With a cloud session's flags and settings, yes. Under the sandbox itself: not run. An agent is `"custom"` unless tool details are on                                   |
| Does `SessionEnd` run when a session is stopped? (S3)                                                                 | On SIGTERM, SIGINT, and SIGHUP, yes. On SIGKILL, no                                                                                                                    |
| Can a workflow's own token read a card's moves, and a pull request's history and its checks' times? (A3, A8)          | Moves on an organization's board: no. A pull request's ready and draft history, and its checks' and statuses' times: yes. Run in #175's build, in a scratch repository |
| Does a token of the App `lunamill init --org` registers, asked for boards and issues alone, read a card's moves? (A8) | On the organization's board: yes, both moves, at 5,000 requests an hour. On a board a user owns: none, with no error                                                   |
| Can a board a user owns have its card's moves read at all? (D4)                                                       | Yes, with its owner's own sign-in. The workflow's own token got none, with no error                                                                                    |

Not checked:

- A real cloud run under its sandbox.
- An interactive session whose terminal window closes. SIGHUP to a
  headless one stands in for it.
- A user-owned board's moves read with a personal access token a person
  made for the board. A person's `gh` sign-in stood in for it (D4).
- The workflow's own token's real limit (A4).
- How long a Jira site keeps a changelog (R11).

## 8. What this means for open work

- **#175** was cut again to D1's re-read alone: a pull request's states,
  its CI runs, and the moves to Ready, each with an ID made from its fact
  (R2), read from GitHub by the Report job on the runs D1 allows, and by
  the commands a session runs. lunamill.ai's half of the ticket reads
  them (R8). Its window starts and stage starts went to #171.
- **#171** sends one event for each request (D3), each stretch of
  working time, each window a command closed, and each skill's and
  agent's run, read from the transcripts (D2), with `lunamill skill end`
  marking where a skill ends, since Claude Code's own name for the skill
  does not last (S10). It adds the `SessionEnd` hook, the sweep, and the
  daily check of D2. lunamill.ai's half of the ticket reads the five new
  types (R8, L3).
- **#181** sends no new event. lunamill.ai works out how long a pull
  request waited on its owner from what #175 and #171 send, and Lunamill
  now also sends the CI runs on commits a force push replaced (A19). One
  recorded pull request, #222 in `fixtures/pull-requests.json`, tests both
  halves (R8). lunamill.ai#47 reads the waits.
- **#153**, the setting that turns telemetry off, stands apart from every
  decision here.
- **lunamill.ai#45, #46, and #47** each wait on facts section 2 shows as
  unread or unsent. Each is cut again against D1 to D3, with its
  reader (R8).

## Sources

- sessions: https://code.claude.com/docs/en/sessions.md
- data usage: https://code.claude.com/docs/en/data-usage.md
- hooks: https://code.claude.com/docs/en/hooks.md
- headless: https://code.claude.com/docs/en/headless.md
- monitoring: https://code.claude.com/docs/en/monitoring-usage.md
- cost tracking: https://code.claude.com/docs/en/agent-sdk/cost-tracking.md
- workflow events: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- automating projects: https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/automating-projects-using-actions
- rate limits: https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api
- Actions settings: https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository
- webhook events: https://docs.github.com/en/webhooks/webhook-events-and-payloads
- projects: https://docs.github.com/en/rest/projects/items
- failed deliveries: https://docs.github.com/en/webhooks/using-webhooks/handling-failed-webhook-deliveries
- troubleshooting: https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/troubleshooting-webhooks
- Jira changelog: https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/#api-rest-api-3-issue-issueidorkey-changelog-get
- Jira changelog notice: https://developer.atlassian.com/cloud/jira/platform/change-notice-changelogs-are-now-limited-to-the-100-most-recent-items
- Swarmia: https://help.swarmia.com/resources/security-and-data-retention/data-access
- DX: https://docs.getdx.com/data-extractor/
- Harness: https://developer.harness.io/kb/reference-architectures/sei/sei-architecture
