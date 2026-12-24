# Design

Both parts start from each repository's default branch. Nothing of #175's first build is left to read, and none of it is needed.

## Where it goes

In lunamill-ai/lunamill:

- `src/code-host/types.mts`: `WorkflowRun` gains `branch`, `headRepository`, and `createdAt`, and `PullHistory` gains `headRepository`, each `string | null`.
- `src/code-host/github.mts`: `HISTORY_FIELDS` gains `headRepository { nameWithOwner }`, which both history queries share, and `historyOf` passes it on. `RestRun` and `runOf` gain `head_branch` and `head_repository.full_name`, which GitHub's list of runs already returns. No request is added.
- `src/telemetry/pulls.mts`: `readRuns` matches a run to a pull request by its branch first, then by its commit ("Contracts"). `readPull`, `readPulls`, and `pullEvents` keep their shapes.
- `tests/memory-code-host.ts`: its histories and runs take the new fields. Its runs already take a `branch`.
- `packages/telemetry/fixtures/pull-requests.json`: a third pull request, #222, with the keys the other two have, and two more, `session` and `waits` ("Contracts"). The folder is outside `src/`, so nothing of it is compiled into `dist`.
- `packages/telemetry/MODEL.md`: section 2's row, section 3's facts, D1's table, and section 8, as "Proposed docs" lists under "What changes in the docs and the model". The facts are A19 and on, each with its source.
- OpenSpec: `lunamill specs new 181`, then lines 1 to 4 as added requirements of `telemetry-ci`. Its first requirement still holds as written.

In lunamill-ai/lunamill.ai, whose `specs` is `none`:

- `packages/telemetry`: synced with `scripts/sync-telemetry.sh PATH`, never edited there. PATH is lunamill-ai/lunamill on this ticket's branch, where `lunamill workspace 181` prints it. Today the copy is the same as Lunamill's default branch, so the fixture is all the sync brings.
- `packages/db/src/waits.ts`, new, exported from `packages/db/src/index.ts`: the rule as one function with no SQL in it, and the reads that hand it its facts ("Contracts"). Tenant reads go through `inWorkspace`, as `history.ts` does.
- `packages/db/migrations/`: one migration, with the next free number, that adds two indexes and no table: `ci_runs (workspace_id, repo, pr)` and `session_working (workspace_id, start)`. Today a pull request's CI runs are found by commit alone, and the earliest working time by reading every row.
- `packages/db/tests/waits.test.ts`, new, and `packages/db/tests/query-cost.test.ts`.
- Nothing in `apps/`, and `ROLLUPS_VERSION` stays as it is: `apply` in `packages/db/src/rollup.ts` already keeps every row the waits read.

## Contracts

- **Which runs the read keeps for a pull request,** in `readRuns`, over the runs a `push` or a `pull_request` event started:
  1. First, for each pull request whose `headRepository` is not null: every run not yet taken whose `branch` is the pull request's `branch`, whose `headRepository` is the pull request's, and whose `createdAt` is at or after the pull request's `createdAt`. When the newest of the pull request's `closed`, `merged`, and `reopened` entries is a `closed` or a `merged`, the run's `createdAt` is also at or before that entry. The issue's design says `startedAt`, which GitHub moves when a run is run again, so a run would be dropped, or taken by a later pull request from the same branch name.
  2. Then, as today: every run not yet taken whose commit is one of a pull request's commits, going to the first such pull request.
  3. Each earlier attempt of a kept run is read with `runAttempt`, as today.
- **The fixture's entry for #222** in `pull-requests.json`:
  - `repo`, `pr`, `answers`, and `events`, as the other two entries have them. `answers` is "GitHub's recorded answers" below, as it stands. `events` is the three states and seven CI runs of "What #222's record gives".
  - `session`: the `session.working` and the `session.work` of each of the five cloud runs below, ten events, written as the entries of `events` are, without `v` and `where`. They are the two events `runEvents` in `src/telemetry/publish.mts` builds from a run's `session`, `started`, and `ended`, with `pull` 222.
  - `waits`: the seven waits below, as `{ "kind", "from", "to" }`, with times as `toISOString()` writes them.
- **In lunamill-ai/lunamill.ai, `packages/db/src/waits.ts`:**
  - `type Wait = { kind: "ready" | "merge"; from: string; to: string | null }`, times as `toISOString()` writes them.
  - `waitsOf(facts): Wait[]`, the rule alone. `facts` is one pull request's states as `pullHistory` gives them, its CI runs as `{ commit, workflow, start, at, result }`, the stretches an agent worked on it as `{ from, to }`, and `since`, the workspace's first working time or null.
  - `pullWaits(db, workspaceId, pulls)`, for any number of `{ repo, pr }`: each one's waits, from a fixed number of queries however many pull requests it is given. lunamill-ai/lunamill.ai#47 calls it for up to 100 at once.
  - `ticketWaits(db, workspaceId, repo, ticket)`: line 16, as `(Wait & { repo: string; pr: number })[]`.
- **The stretches an agent worked on a pull request** are the parts of `session_working`, joined for a session as `PLACED` in `packages/db/src/placed.ts` joins them, that fall in a row of `session_windows` with the pull request's `repo` and `pr`, or with `pr` null and the `ticket_repo` and `ticket` of the pull request's row in `pr_tickets`, whose ticket's repository is `coalesce(ticket_repo, repo)`. Another pull request's window is not one, even when both build one ticket.
- **Ties.** Two runs that start at the same moment on different commits: the newest commit is that of the one with the later `at`, then the greater commit ID. Two states at the same moment go in the order `pullHistory` already gives them.

## States

At any moment a pull request is in one of these, and the first that applies wins. Only the last two are waits.

| State                      | When                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Not open                   | Before it opened, between a close and a reopen, and after a merge                                                                     |
| Agents working             | An agent is working on it (line 10)                                                                                                   |
| Waiting on CI              | A CI run on it is going (line 9)                                                                                                      |
| No wait                    | It has no CI run that has started, CI has not passed on its newest commit, or the moment is before the workspace's first working time |
| Waiting to be marked ready | It is a draft                                                                                                                         |
| Waiting for a merge        | It is not a draft                                                                                                                     |

`waitsOf` cuts the pull request's time at every state, every run's `start` and `at`, every stretch's `from` and `to`, and `since`, reads the state at the start of each piece, and joins neighboring pieces of one kind.

## Edge cases

- **A run that was run again.** Each attempt is a CI run of its own, with its own `start` and `at`. The newest attempt of a workflow's newest run is the one with the latest `start`.
- **A run canceled by the next push.** It ends as `canceled`, and the next commit's run has started by then, so the newest commit has moved on.
- **A pull request made a draft again** while it waits for a merge: that wait ends, and one to be marked ready starts (line 12).
- **A pull request closed and reopened.** No wait while it is closed. At the reopen, the rule is read again from its CI runs as they stand.
- **A pull request still open.** Its last wait has no end. Nothing takes the time of the read: #47 passes its own "now".
- **An unfinished CI run is not stored,** so an open pull request can read as waiting while CI runs, until the run arrives (Decisions).
- **A branch's name used again.** A ticket built twice has two pull requests from one branch name. Step 1 of "Which runs the read keeps" holds each to its own open time.
- **A pull request from a fork.** Its runs name the fork as their head repository, and so does the pull request. A deleted fork leaves `headRepository` null, and its runs are matched by commit alone.
- **GitHub's 1,000-run limit** (A17) is unchanged: the read lists the same runs as today.
- **A workspace that sent pull requests before any working time.** Their waits start at its first working time, or are left out (line 15).

## Risks and rollback

- **More `ci.run` events for a rebased pull request.** Each is a fact GitHub records, stored once for its ID, and the app's ticket timeline already draws every CI run of a ticket's pull requests. If one is wrong, revert Lunamill's pull request: what was sent stays stored, and harms nothing.
- **A run given to the wrong pull request by its branch.** Lines 2 to 4 are the cases. If another turns up, step 1 of "Which runs the read keeps" is the place, and reverting it leaves the read as it is today.
- **The waits are read by nothing until lunamill-ai/lunamill.ai#47,** so a wrong rule shows on no page. It is fixed in `waitsOf`, with nothing stored to repair.
- **The migration only adds indexes.** Reverting the pull request leaves them, unused.

## Dependencies

- **Owner-only steps:** none.
- **Waits on:** nothing open.
- **Waiting on this:** lunamill-ai/lunamill.ai#47, already recorded there. It reads `pullWaits` and `ticketWaits`, and builds its own tests from the fixture's entry for #222.
- **Between the two repositories:** no merge order (Decisions). lunamill-ai/lunamill.ai's build reads the fixture from lunamill-ai/lunamill's branch for this ticket.
- **No `lunamill-trace`:** nothing here alters what triggers a step, who runs, or when.
- **No `docs-reader` read:** no page under `docs/` and no `README.md` changes.

## What #222's record gives

All times are UTC, on 2026-12-24. #222 is lunamill-ai/lunamill's pull request from branch `219`, a cloud build.

Its states, as `pr.state`:

| State                       | At       |
| --------------------------- | -------- |
| `opened`, with `draft` true | 01:08:40 |
| `ready`                     | 01:12:42 |
| `merged`                    | 03:20:52 |

Its CI runs, as `ci.run`, each one attempt. Workflow `419745781` is CI, and `434057549` is "Lunamill review". The first two commits are the ones a rebase replaced at 02:33:18, and are no longer in the pull request's list:

| Run         | Workflow    | Commit     | Start    | At       | Result   |
| ----------- | ----------- | ---------- | -------- | -------- | -------- |
| 51479606246 | `419745781` | `5c162f57` | 01:08:43 | 01:12:36 | `passed` |
| 51479606387 | `434057549` | `5c162f57` | 01:08:43 | 01:09:25 | `passed` |
| 51480242198 | `434057549` | `5c162f57` | 01:12:45 | 01:13:11 | `passed` |
| 51482459827 | `419745781` | `a8981f4e` | 01:26:56 | 01:30:35 | `passed` |
| 51482459773 | `434057549` | `a8981f4e` | 01:26:56 | 01:27:42 | `passed` |
| 51492484561 | `419745781` | `8dfd1ab6` | 02:33:23 | 02:37:41 | `passed` |
| 51492484652 | `434057549` | `8dfd1ab6` | 02:33:23 | 02:34:07 | `passed` |

Today's read gives the last two alone. The other nine runs GitHub lists on the branch were started by `pull_request_target` and `pull_request_review`, and are never sent.

Its five cloud runs, each from the `usage.json` its Session job kept. Each is one stretch of working time and one window naming pull request 222, with the run's kind as its stage:

| Kind     | Session                                | Started      | Ended        |
| -------- | -------------------------------------- | ------------ | ------------ |
| `build`  | `47711d58-698f-4511-93b0-bbbfea63c1e9` | 00:27:51.095 | 01:08:09.263 |
| `review` | `633b0bad-7111-46dc-ab93-4da8b2c5d96f` | 01:14:23.764 | 01:16:44.143 |
| `answer` | `511b167b-b1e3-42a1-aa74-68b23cb7aefa` | 01:19:00.024 | 01:26:15.780 |
| `review` | `dd4e5992-03f5-4b6b-bae9-a578dc151a68` | 01:28:41.876 | 01:29:22.551 |
| `review` | `848c0a6c-9f0c-41ed-8cc5-c065b9311578` | 02:34:52.288 | 02:36:29.912 |

The build's run ended before the pull request opened. It built ticket 219 of lunamill-ai/lunamill, which the fixture leaves to each test to link.

Its waits, by the rule:

| Kind    | From         | To           | Lasted     |
| ------- | ------------ | ------------ | ---------- |
| `ready` | 01:12:36.000 | 01:12:42.000 | 6s         |
| `merge` | 01:12:42.000 | 01:12:45.000 | 3s         |
| `merge` | 01:13:11.000 | 01:14:23.764 | 1m 12.764s |
| `merge` | 01:16:44.143 | 01:19:00.024 | 2m 15.881s |
| `merge` | 01:26:15.780 | 01:26:56.000 | 40.22s     |
| `merge` | 01:30:35.000 | 02:33:23.000 | 1h 02m 48s |
| `merge` | 02:37:41.000 | 03:20:52.000 | 43m 11s    |

That is 6 seconds to be marked ready, and 1h 50m 10.865s for a merge. With the last commit's two runs alone, the only wait is the last row.

## GitHub's recorded answers

Read on 2026-12-24 with the queries the read makes, and cut to the fields the other two entries keep, with the two fields this ticket adds. It is the `answers` of the fixture's entry, as it stands:

```json
{
  "pullHistory": {
    "data": {
      "repository": {
        "pullRequest": {
          "number": 222,
          "createdAt": "2026-12-24T01:08:40Z",
          "updatedAt": "2026-12-24T03:20:55Z",
          "isDraft": false,
          "headRefName": "219",
          "commits": {
            "nodes": [
              {
                "commit": { "oid": "a1693a813f4e6518548d3ee6e9c9def5c03ac34f" }
              },
              {
                "commit": { "oid": "6381686d569b499aa5ba10a0a53f895433ade5f0" }
              },
              {
                "commit": { "oid": "eb795200b01768f86260c9db45a58fa26d6ac1b8" }
              },
              {
                "commit": { "oid": "770fefdab88a66549510d86c482e30a8a530c6d6" }
              },
              {
                "commit": { "oid": "e2638bfeb5a9196fd1695f8fdc1dcc7ea9581544" }
              },
              {
                "commit": { "oid": "b1fa136da48f589881fe19349d1e3bdf33d882c1" }
              },
              {
                "commit": { "oid": "ebaeac49cdf01183461082025b7c8a3d2aa2f630" }
              },
              {
                "commit": { "oid": "4a4cd110f0878e96f7544c6d6ac8d140f1220297" }
              },
              {
                "commit": { "oid": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f" }
              }
            ],
            "pageInfo": { "hasNextPage": false, "endCursor": "OQ" }
          },
          "timelineItems": {
            "nodes": [
              {
                "__typename": "ReadyForReviewEvent",
                "createdAt": "2026-12-24T01:12:42Z"
              },
              {
                "__typename": "MergedEvent",
                "createdAt": "2026-12-24T03:20:52Z"
              },
              {
                "__typename": "ClosedEvent",
                "createdAt": "2026-12-24T03:20:52Z"
              }
            ],
            "pageInfo": {
              "hasNextPage": false,
              "endCursor": "Y3Vyc29yOnYyOpPPAAABoqYQ2iABqzQwNTIyMDg5MTI2"
            }
          },
          "headRepository": { "nameWithOwner": "lunamill-ai/lunamill" }
        }
      }
    }
  },
  "workflowRuns": {
    "total_count": 16,
    "workflow_runs": [
      {
        "id": 51499543113,
        "name": "#222 at 8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T03:20:55Z",
        "created_at": "2026-12-24T03:20:55Z",
        "updated_at": "2026-12-24T03:21:55Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51497704771,
        "name": "#222 at 8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "status": "completed",
        "conclusion": "skipped",
        "run_started_at": "2026-12-24T03:08:41Z",
        "created_at": "2026-12-24T03:08:41Z",
        "updated_at": "2026-12-24T03:08:50Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51495463508,
        "name": "#222 at 8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "status": "completed",
        "conclusion": "skipped",
        "run_started_at": "2026-12-24T02:53:33Z",
        "created_at": "2026-12-24T02:53:33Z",
        "updated_at": "2026-12-24T02:53:41Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51493206733,
        "name": "#222 at 8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "status": "completed",
        "conclusion": "skipped",
        "run_started_at": "2026-12-24T02:38:09Z",
        "created_at": "2026-12-24T02:38:09Z",
        "updated_at": "2026-12-24T02:38:20Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51492484652,
        "name": "Lunamill review",
        "run_attempt": 1,
        "workflow_id": 434057549,
        "event": "pull_request",
        "head_branch": "219",
        "head_sha": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T02:33:23Z",
        "created_at": "2026-12-24T02:33:23Z",
        "updated_at": "2026-12-24T02:34:07Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51492484561,
        "name": "CI",
        "run_attempt": 1,
        "workflow_id": 419745781,
        "event": "pull_request",
        "head_branch": "219",
        "head_sha": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T02:33:23Z",
        "created_at": "2026-12-24T02:33:23Z",
        "updated_at": "2026-12-24T02:37:41Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51492480651,
        "name": "#222 at 8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "8dfd1ab60ea2ee87db20ad4bea777bd23dc5640f",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T02:33:21Z",
        "created_at": "2026-12-24T02:33:21Z",
        "updated_at": "2026-12-24T02:37:21Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51482462476,
        "name": "Lunamill",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_review",
        "head_branch": "219",
        "head_sha": "a8981f4ee5694eda6ef3d640d3a07d2feac8d85d",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:26:57Z",
        "created_at": "2026-12-24T01:26:57Z",
        "updated_at": "2026-12-24T01:27:20Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51482459773,
        "name": "Lunamill review",
        "run_attempt": 1,
        "workflow_id": 434057549,
        "event": "pull_request",
        "head_branch": "219",
        "head_sha": "a8981f4ee5694eda6ef3d640d3a07d2feac8d85d",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:26:56Z",
        "created_at": "2026-12-24T01:26:56Z",
        "updated_at": "2026-12-24T01:27:42Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51482459827,
        "name": "CI",
        "run_attempt": 1,
        "workflow_id": 419745781,
        "event": "pull_request",
        "head_branch": "219",
        "head_sha": "a8981f4ee5694eda6ef3d640d3a07d2feac8d85d",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:26:56Z",
        "created_at": "2026-12-24T01:26:56Z",
        "updated_at": "2026-12-24T01:30:35Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51482456820,
        "name": "#222 at a8981f4ee5694eda6ef3d640d3a07d2feac8d85d",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "a8981f4ee5694eda6ef3d640d3a07d2feac8d85d",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:26:55Z",
        "created_at": "2026-12-24T01:26:55Z",
        "updated_at": "2026-12-24T01:29:52Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51480243671,
        "name": "#222 at 5c162f57d52ed4257f293f1c41ab315d949e79ea",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "5c162f57d52ed4257f293f1c41ab315d949e79ea",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:12:46Z",
        "created_at": "2026-12-24T01:12:46Z",
        "updated_at": "2026-12-24T01:17:13Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51480242198,
        "name": "Lunamill review",
        "run_attempt": 1,
        "workflow_id": 434057549,
        "event": "pull_request",
        "head_branch": "219",
        "head_sha": "5c162f57d52ed4257f293f1c41ab315d949e79ea",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:12:45Z",
        "created_at": "2026-12-24T01:12:45Z",
        "updated_at": "2026-12-24T01:13:11Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51479606387,
        "name": "Lunamill review",
        "run_attempt": 1,
        "workflow_id": 434057549,
        "event": "pull_request",
        "head_branch": "219",
        "head_sha": "5c162f57d52ed4257f293f1c41ab315d949e79ea",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:08:43Z",
        "created_at": "2026-12-24T01:08:43Z",
        "updated_at": "2026-12-24T01:09:25Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51479606246,
        "name": "CI",
        "run_attempt": 1,
        "workflow_id": 419745781,
        "event": "pull_request",
        "head_branch": "219",
        "head_sha": "5c162f57d52ed4257f293f1c41ab315d949e79ea",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:08:43Z",
        "created_at": "2026-12-24T01:08:43Z",
        "updated_at": "2026-12-24T01:12:36Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      },
      {
        "id": 51479606608,
        "name": "#222 at 5c162f57d52ed4257f293f1c41ab315d949e79ea",
        "run_attempt": 1,
        "workflow_id": 434066399,
        "event": "pull_request_target",
        "head_branch": "219",
        "head_sha": "5c162f57d52ed4257f293f1c41ab315d949e79ea",
        "status": "completed",
        "conclusion": "success",
        "run_started_at": "2026-12-24T01:08:43Z",
        "created_at": "2026-12-24T01:08:43Z",
        "updated_at": "2026-12-24T01:09:52Z",
        "head_repository": { "full_name": "lunamill-ai/lunamill" }
      }
    ]
  },
  "attempts": {}
}
```
