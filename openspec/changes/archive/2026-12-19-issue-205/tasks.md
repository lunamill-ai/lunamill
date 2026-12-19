## 1. End marks

- [x] 1.1 In `tests/` beside the existing `runsIn` tests, add one failing test for each of line 9's three forms and line 10's redirect, each from a transcript built by hand as `tests/runs.test.ts` builds its own, then change the reader. Verify each test was red on its own assertion first.
- [x] 1.2 Add a test for line 11, and mutate the `skill end` check to see it fail.
- [x] 1.3 Keep the existing tests for a mark that only mentions the command, and for a result without the line.

## 2. The stage's start

- [x] 2.1 Unit tests for `opener`: an open skill after `since` with no message after it; one started before `since`; one with a message after it; a typed skill; no open skill; an unreadable transcript. Red first.
- [x] 2.2 Tests for `startClock` through `claim` and `refining` with a fake `sessions.opener`: line 1's window end and clock start, line 2's, and line 4 with telemetry off.

## 3. A window's repository

- [x] 3.1 Tests for `takeCost`'s `close`, `startClock`, `endSession`, and the sweep: lines 5 to 8, including a clock file with a pull request and no `prRepo`.
- [x] 3.2 A test for `workEvent` with and without `w.repo`.

## 4. Verify

- [x] 4.1 Map each Spec line, 1 to 11, to the test that exercises it, and write any that is missing.
- [x] 4.2 `lunamill specs finish 205`, `npm run format`, and `lunamill gate`.
