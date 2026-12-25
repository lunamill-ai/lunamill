# Tasks

## 1. The sign-in moment

- [x] 1.1 `login` keeps `signed-in` beside the key, and a second `login` replaces it, tested in `tests/telemetry.test.ts` beside "keeps the key the device flow gives", with `now` stubbed. Line 1.
- [x] 1.2 Each way `login` fails leaves an earlier key, its `signed-in`, and a waiting event as they were. Line 2.
- [x] 1.3 `Spool.clear()`, and `login` dropping what waits without a line. Line 3.
- [x] 1.4 `logout` with 14, 1, and no events waiting, and on a machine that is not signed in, by its exact output and what is left in the spool. Lines 4 to 6.
- [x] 1.5 After a send that failed, `login` and `logout` each leave `status` with no `Last error` and no `Next try`, and an event recorded after `login` is sent at once. Line 7.
- [x] 1.6 `login` with an earlier key in the file: the revoke request carries that key and comes after the token answer, and the file holds the new key. With a revoke that throws, and one that answers 500, the output is the same, the exit is 0, and the new key is kept. With only `LUNAMILL_TELEMETRY_TOKEN` set, and with no earlier key, no revoke is requested. A failed sign-in requests none. Lines 2, 8, and 9.

## 2. When a session sends from

- [x] 2.1 First, the ticket's two reproductions as tests in `tests/session-end.test.ts`, seen failing on `main`: a session that ended with no key, then a sign-in, then another session's `session-end`; and a session that ended under `DO_NOT_TRACK=1`, then another session's `session-end` without it. Neither first session is read, by a `read` that records each path and returns the real text, or sent, by the events the fake app got. A `read` that throws proves nothing here: `sweep` swallows it, so the test would pass on `main`. The first session's transcript was last written over an hour ago, by `utimesSync`, or the sweep leaves it alone anyway. Lines 10 and 14.
- [x] 2.2 `touch` and `sendingFrom` in `sessions.mts`, tested in `tests/telemetry-sessions.test.ts` over the table under "States". Lines 10 and 13 to 17.
- [x] 2.3 `sessionEvents` and `workEvent` take `from`: a request, a stretch, a run, a window, and a tied agent's window on each side of the moment, and across it. Lines 20 to 23.
- [x] 2.4 `recordOf`, `machineSessions`, `sendSession`, `endSession`, and `sweep` as "Where it goes" says. Tests: a session running at the sign-in, through a command's `send`; a paused session resumed without the variable; a paused session resumed with no key, then signed in on, sent from the sign-in; a key from the variable with a session that ran with it, one that never did, and one resumed without it and then with it again; a machine with a key and no `signed-in`; a session on a machine whose key has a `signed-in` from before it, whose first send failed; and the 30-day removal of a session that is passed over. Lines 10 to 19.
- [x] 2.5 The tests that send with `LUNAMILL_TELEMETRY_TOKEN` and a record they write give that record a `keyedFrom` in their `record` helper: `tests/session-end.test.ts`, `tests/telemetry.test.ts`, `tests/work-agents.test.ts`, and any other the change turns red for that reason alone.

## 3. The docs

- [x] 3.1 The pages of line 24, with the `docs-writing` skill loaded first. A search of `docs/` for "30 days" finds no line that says a sign-in or a pause sends them. Line 24.

## 4. Check

- [x] 4.1 Map each Spec line to the test that exercises it, and write any that is missing.
- [x] 4.2 Run the ticket's two reproductions by hand against a fake server, and put what was sent in the pull request.
- [x] 4.3 `npm run format`, then `lunamill gate`.
