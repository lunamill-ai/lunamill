# Tasks

## 1. The read, in lunamill-ai/lunamill

- [ ] 1.1 Run `lunamill specs new 181`, and write lines 1 to 4 as added requirements of `telemetry-ci`. `lunamill specs check` passes.
- [ ] 1.2 Add #222's entry to `packages/telemetry/fixtures/pull-requests.json`, with `answers` from "GitHub's recorded answers" and `events` checked row by row against "What #222's record gives". Run `lunamill test-one tests/telemetry-pulls.test.ts "the recorded pull requests"` and see it fail on #222, with two CI runs where the fixture has seven.
- [ ] 1.3 Add `branch` and `headRepository` to the adapter's runs, and `headRepository` to its histories, in `src/code-host/types.mts`, `src/code-host/github.mts`, and `tests/memory-code-host.ts`. A test beside the code host's other reads that GitHub's answers give each field, and null for a pull request whose head repository is gone.
- [ ] 1.4 Change `readRuns` as "Which runs the read keeps" says. Tests in `tests/telemetry-pulls.test.ts`, each seen failing first: a run on a replaced commit is sent for its pull request (line 1); one on the branch from before the pull request opened, and one from after it merged, are not (line 2); one on a branch of that name in another repository is not (line 3); and one whose commit two pull requests hold goes once, to the pull request whose branch it ran on (line 4). The test of 1.2 now passes, and the other two recorded pull requests still give exactly their events.
- [ ] 1.5 Add `session` to #222's entry. A test beside the tests of `runEvents` in `tests/telemetry.test.ts` that, for each of the five runs, the fixture's `session.working` and `session.work` are the ones `runEvents` builds from its kind, session, start, and end, with `pull` 222.
- [ ] 1.6 Add `waits` to #222's entry, from the table. Nothing in this repository reads it: lunamill-ai/lunamill.ai's test does (2.4).
- [ ] 1.7 Update `packages/telemetry/MODEL.md`: section 2's row, the four facts as A19 and on, D1's table, and section 8. Search `README.md` and `docs/` for a line that says which CI runs are sent. There is none today: change any there is by then.

## 2. The waits, in lunamill-ai/lunamill.ai

- [ ] 2.1 Run `scripts/sync-telemetry.sh PATH`, with the path `lunamill workspace 181` prints for lunamill-ai/lunamill. `npm run check:telemetry-dist` passes, and `packages/telemetry/fixtures/pull-requests.json` holds #222. The script's last line names the commit it copied, with git: if that line alone fails where PATH is not a checkout, the copy and the build before it are done.
- [ ] 2.2 `waitsOf` in `packages/db/src/waits.ts`. Tests in a new `packages/db/tests/waits.test.ts`, with made-up times and no database, each seen failing first: lines 5 to 9 and 11 to 15, among them a draft whose agent is still working with CI passed, which has no wait (line 10); a pull request made a draft again (line 12); a failed run with nothing going (line 14); and a wait cut at `since` (line 15).
- [ ] 2.3 The migration with the two indexes, then `pullWaits` and `ticketWaits`. Tests in the same file on PGlite, with events sent in as `packages/db/tests/pull-history.test.ts` sends them: working time in a window naming the pull request, in one naming its ticket, and in another pull request's window (line 10); a ticket with two pull requests, and a pull request tied to none (line 16); and the same events in reverse order, each sent twice, with a stretch of working time that arrives after the first read (line 17).
- [ ] 2.4 A test that #222's `events` and `session` from the fixture, sent in as the recorded pull requests are in `pull-history.test.ts`, give exactly its `waits`. With the five CI runs on its replaced commits left out, they give the last wait alone.
- [ ] 2.5 Add `pullWaits` to `packages/db/tests/query-cost.test.ts`, bounded as the reads beside it are: the rows it reads for one pull request do not grow with the other pull requests' CI runs or the other sessions' working time.

## 3. Verify

- [ ] 3.1 Map every Spec line to the test that exercises it, lines 1 to 4 in lunamill-ai/lunamill's pull request body and lines 5 to 17 in lunamill-ai/lunamill.ai's, and write any that is missing.
- [ ] 3.2 No end-to-end spec is added: no page changes. Run `lunamill gate` in each repository.
