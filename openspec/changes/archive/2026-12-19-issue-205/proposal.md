# Proposal

From [lunamill-ai/lunamill#205](https://github.com/lunamill-ai/lunamill/issues/205).

## Why

Three ways a session's work lands in the wrong place on app.lunamill.ai, all found on one ticket's timeline, #194, built on 2026-12-04 in a session that refined it first and then built it across two repositories. Each is in what Lunamill sends, not in how the app draws it, and each can be fixed alone. No fix may name a skill or an agent: it has to hold for a customer's own skills as well.

They are one ticket by the owner's choice, on 2026-12-18, to keep the tickets few. What the app draws from correct data is lunamill-ai/lunamill.ai#70.

### 1. A build is drawn under Refine

#### What a user sees

On #194's timeline:

- Under Refine: `lunamill-build`, drawn from 00:58 to 02:46, own cost $19.98.
- Under Build: the stage's bars from 00:58 to 02:27 and $30.08, with the build skill missing from the rows under it.

The same is on #170, #192, and #194 here, and on lunamill-ai/lunamill.ai#45 and lunamill-ai/lunamill.ai#56. A session that builds without refining first comes out right.

A second form of it: `lunamill-refine` for #192 is drawn on #170's timeline, under Build, and is missing from #192's, because that session went from building #170 to refining #192.

#### Why

A skill starts 12 to 22 seconds before it runs the command that starts its stage, `lunamill ticket claim N` or `lunamill ticket refining N`. That command closes the window before it at now, under the stage the clock held (`startClock` in `src/ticket.mts`). So those seconds belong to the earlier stage, and the skill's start falls in them.

The dashboard files a run under the window that holds its start (`stageRuns` in `packages/db/src/placed.ts` of lunamill-ai/lunamill.ai, by lunamill-ai/lunamill.ai#45). So the whole run, with its whole own cost, lands under the earlier stage, or on the earlier ticket.

A session with no clock yet is right only because its first window starts when the session was first seen.

#### Decided

The owner chose, on 2026-12-18, what the correct stage of a run is: **a run that starts a stage belongs to that stage.** `lunamill-build` ran `claim`, so it is Build.

Not chosen: filing a run under the stage where most of its cost fell, a rule in the dashboard. It would also fix the rows already sent, but it leaves #192's row on #170, leaves about 1% of a build under Refine on Breakdown, and moves a run that was never closed to wherever its leftover cost fell.

#### The change this points to

In the CLI alone, with the dashboard's rule unchanged: when `claim` or `refining` runs in a session whose clock is running, the earlier window closes just before the skill that ran the command started, and the new stage starts there, in place of at now. With no such skill it closes at now, as today.

Measured on the sessions that were sent, replayed through the dashboard's own ingest, query, and layout, by two assessors working apart:

- No `lunamill-build` row is left under Refine, and #192's `lunamill-refine` row is on #192.
- Breakdown shows a build as all Build.
- The edge has to fall before the skill's start, not on it: an edge equal to the start still leaves the run in the earlier window, and 1 millisecond earlier does not.
- The request that called the skill moves into the new stage with it: at most about $1.70 on a ticket.

It changes what the "A clock moved to new work" requirement of `openspec/specs/telemetry-windows/spec.md` says ("closes the window from the clock's start to now"), which the owner approved in #171, and the walkthrough in #171.

#### For refinement to settle

- **Which skill counts as the one that ran the command.** The assessors' form was "the latest skill that started inside the window being closed". A skill that never ran its end mark stays open, which is item 2 below. If a later `claim` took such a skill for its own, the new stage would start long before the owner asked for it. `src/lib/runs.mts` already picks the innermost open skill when it reads `claim` or `refining` (`startsWork`); the two should agree.
- **Where the command finds the skill's start.** `claim` would read the session's transcript. Checked once, on 2026-12-18 in the desktop app: an entry written a second or more before a command runs is in the file when it runs, while the entry of the command itself can be a fraction of a second late. Not checked in the terminal, or for a skill started inside a subagent.
- **What a user sees change**, if anything, in a command's output or the docs, which decides whether this is spec work or a small change with one changed spec line.

#### What it does not fix

- The rows already sent stay under Refine on the five tickets above, since an event is never changed. They are fixed by hand in the dashboard's database, or left.
- A session in the cloud is not affected: it sends one window whose stage is its run's kind. This is from reading `src/telemetry/publish.mts`, not from a run.

### 2. A skill that never ran its end mark stays open, and takes in its parent's cost

#### What a user sees

On #194's timeline, `lunamill-trace` is drawn from 01:48 to about 02:46, 58 minutes, with own cost $5.27 and 32 minutes of working time. The trace gave its report at 01:53:58. Its bar fades at the end, which the legend calls an approximate end, but nothing marks its cost or its time as approximate.

#### Why

The build started `lunamill-trace` at 01:48:29, and the session never ran `lunamill skill end lunamill-trace`, though the skill's text asks for it twice. The run reader waits for the mark of a skill whose instructions hold one, so the run stayed open until its parent's own mark, `lunamill skill end lunamill-build`, at 02:46:02, and was ended there by rule.

A request counts to the innermost open run. So from the report on, the build's own work counted to the trace:

| Requests of the main session           | Count | Cost  |
| -------------------------------------- | ----- | ----- |
| The trace, up to its report            | 5     | $0.19 |
| After the report, counted to the trace | 102   | $5.14 |

- `lunamill-trace` shows $5.27, of which about $0.19 was the trace.
- `lunamill-build` shows $19.98 and 46 minutes, which is its work up to 01:48 only.
- `lunamill-test-reviewer` and `lunamill-address-review` were sent with the trace as their parent.

#### Not known

- Why the session skipped the mark. Its context had been compacted five minutes before the trace started, which may be related.
- How often a mark is skipped. This is one run in one session.

#### For refinement to settle

What ends a nested skill's run when its mark never comes, and what the app is told about a run whose end is a guess, so that its cost is not shown as measured. The end mark is a line of a skill's text, which a session can skip; a rule in the reader cannot be skipped.

### 3. Work on a ticket's second repository's pull request is sent under the first repository

#### What a user sees

#194 was built in two repositories: pull request #199 here, and lunamill-ai/lunamill.ai#58. From 02:36:58 the session worked on the second, until it ended at 03:41:17: 96 requests, $6.27, and 14 minutes of working time. None of it is on #194's timeline. The Build stage there shows 1h 24m, which is the first pull request's window alone.

#### Why, from reading the code

- `lunamill pr cost 58` ran in the workspace's clone of lunamill-ai/lunamill.ai and closed a window that names pull request 58.
- A session's record keeps the repository the session was first seen in: `ensureRecord` in `src/telemetry/sessions.mts` takes `found.repo` before the repository of the command that runs. `sendSession` in `src/telemetry/session-send.mts` sends each window under the record's repository. So the window was sent as pull request 58 of lunamill-ai/lunamill.
- The link from the pull request to its ticket, `pr.ticket`, is sent under the repository the command ran in (`prEvent` in `src/pr.mts`), so it names lunamill-ai/lunamill.ai#58.

The app joins a window to a ticket through that link, and the two name different repositories.

#### Not confirmed

Where that time sits in the app. The events as sent are not kept on the machine. The first task is to read the session's windows in the app's database, session `cb857bb0-73e9-4390-b8f9-482a47dcdce5`, and see which repository the windows with pull request 58 carry.

### How far the evidence goes

Item 1 was measured on every session sent from the owner's machine over about 30 hours from 2026-12-02, across this repository and lunamill-ai/lunamill.ai, with at most 10 build runs. Items 2 and 3 are from one session, the one that built #194. Its transcript was replayed through the CLI's own event code and the dashboard's own query and layout, and the replay gives the cost the app shows for every skill and agent on #194, and its Build and Answer working time. The stage windows in the replay are rebuilt from the session's commands. No customer's skill is in any of it.

A result that would prove item 1's change wrong: after it ships, a session that refines and then builds still draws its build under Refine, or a stage starts before the owner's request because of a skill left open.

## What Changes

### Decisions

- **Which rule files a build under Build** (owner, 2026-12-18): a run that starts a stage belongs to that stage. The stage starts just before the skill that started it. "Most of its spend" was the other rule, and was not chosen.
- **Which skill started a stage** (tech lead): the innermost skill open in the session's transcript when `claim` or `refining` runs, used only when it started after the clock's start and no message has come in since it started. In every `claim` and `refining` call on this machine since end marks shipped, that skill started 9 to 34 seconds before the call. The two conditions keep out a skill that was left open: in one session from 2026-12-02, `refining` ran with no new skill while a `lunamill-trace` had been open for 10.6 hours.
- **Item 2 is wider than its heading says** (tech lead, from measurement). Of the 40 skill runs this machine has sent whose instructions held an end mark, 24 ended at their mark, 11 ran their mark and Lunamill did not read it, and 5 never ran it. So the common case is a mark that ran and was missed, and that is what item 2 fixes. A skill that never runs its mark stays as it is today: open until its parent ends, with `ended` `rule`.
- **How a mark is read** (tech lead): by the line `skill end` prints, `ended NAME`, in the call's result. Today's reader also requires the command to be typed as `lunamill skill end NAME` with nothing after it, which is what missed the 11: nine typed as `node bin/lunamill.js skill end NAME`, one with a redirect after the name, and one after a here-document. Tried on the same sessions, 36 of the 40 runs end at their mark, and each of the 16 runs whose end moved is explained by a mark that really ran.
- **Why not another fix to the command reader.** This would be the third round of work on where a run ends, after #184 and #186, so the alternatives were compared first. Teaching the hand-written command splitter each of the four forms is that third round, and the next form breaks it again. A shell-parsing library does not cover `node bin/lunamill.js` or a background command, and the telemetry code uses Node's built-ins only. Having `skill end` write a file reopens the `skill-end` spec's "reads and writes no file" and needs a handover in the cloud. The printed line needs none of these, since the command already prints it.
- **Which repository a window is sent under** (tech lead): its pull request's, which is the one `lunamill pr cost` ran in, and for a window with no pull request the one the command that closed it ran in, with the ticket as that checkout writes it. That is how `ticket.status` and `pr.ticket` already name theirs. It also covers a session that starts in one repository and works a ticket of another: #185 was built from a session opened in lunamill.ai, and its windows were sent under lunamill.ai.
- **The dashboard needs no change for any of the three.** Replayed through its own code, #194's Build is 84 minutes as sent today and 98 with the repository fixed, and `lunamill-build` is under Build with the stage moved. How the dashboard counts a skill's cost across stages is lunamill-ai/lunamill.ai#70, which neither waits on this ticket nor is waited on by it.
- **Lines 5 to 8 are new requirements of `telemetry-windows`.** No spec says today which repository a `session.work` is sent under: it is `ensureRecord` and `sendSession` that give it the session record's.
- **No docs page changes.** No page under `docs/` or `README.md` describes a window's edges, an end mark's form, or a window's repository.
- **No trace.** Nothing here changes what triggers a step, who runs, or when.
- **Blockers:** none in either direction. #187 and #181, the open telemetry tickets, were read, and neither depends on this.
