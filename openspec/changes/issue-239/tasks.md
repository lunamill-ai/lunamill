# Tasks

## 1. The mark on a new pull request

- [ ] 1.1 Add `withOwnerMark` to `src/lib/work-status.mts`. Test it in `tests/status-lib.test.ts`: the mark is added once after an empty line, a body that has it is returned as it is, and a body ending in a watch mark keeps it. Red first.
- [ ] 1.2 `case "open"` in `src/pr.mts` writes the mark with `--draft` (line 1). Test it in `tests/pr.test.ts`, in `describe("open")`, with `onBranch`: the body of `host.pull(8)` and `out` equal to `["8"]`. Red first. Line 2 is the existing "opens a draft from the current branch into the default branch, and prints its number alone", which fails if the mark is always added.
- [ ] 1.3 `--ready` with `--draft` is refused (line 3). Test in the same `describe`: exit 1, the line, and no pull request on the host. Red first.

## 2. `lunamill pr draft N`

- [ ] 2.1 Add `"draft"` to `PR_STEPS` in `src/commands-list.mts`, and `case "draft"`, the header comment, and `USAGE` in `src/pr.mts` (lines 4, 5, 7, 8, and 9). Test each in `tests/pr.test.ts` against the memory code host: what is printed, the exit, and the description after. For line 5, the host's log has no `setBody`. Red first.
- [ ] 2.2 The check after writing (line 6). Test in `tests/pr.test.ts` with a code host whose description loses the mark once after the first `setBody`: the description ends with the mark, and `setBody` ran twice. Where the mark is there, `setBody` ran once. Red first.
- [ ] 2.3 Start the sync (lines 14 and 15). Move the condition and the `?` line out of `main` in `src/ticket.mts` into a function both commands call, with `tests/ticket.test.ts`'s `describe("starting the board sync")` still passing unchanged. Test in `tests/pr.test.ts`, stubbing the sync's start: one start for `Closes #9`, a start in `acme/shop` for `Part of acme/shop#12`, none for a description with no link, none with no board and no statuses, none on lines 7 and 8, and the `?` line with exit 0 when the start throws. Red first.
- [ ] 2.4 Refuse it in the cloud (line 10): `"pr draft"` in `WRITES` in `src/handoff/requests.mts`. Test in `tests/handoff-requests.test.ts` that it is a write and that `allow` refuses it, and in `tests/handoff.test.ts` that `intercept` prints the line, returns 1, and adds nothing to what is asked. Red first.
- [ ] 2.5 Line 11: a test in `tests/pr.test.ts`, beside the `ready` tests, that the description is the same after `ready`. It passes as written, so prove it with one mutation: take the mark out in `case "ready"` and see it fail.

## 3. What the ticket shows

- [ ] 3.1 Line 12: in `tests/status-lib.test.ts`, a ticket whose open draft's body is `withOwnerMark("Closes #7")` derives In review, "Waiting on you", and an empty Runs in. In `tests/board.test.ts`, the same body writes `Waiting on you` to Session, beside #233's test. Prove each with one mutation: have `withOwnerMark` write another text.
- [ ] 3.2 Line 13: in `tests/status.test.ts`, beside #233's row test, a draft whose body has the mark and a watch mark a minute old prints `Waiting on you` on the row and a line ending ` · a session is watching it`. Prove it with one mutation: have `reviewSession` return the claim's session when the body has a watch mark.

## 4. The docs

- [ ] 4.1 `docs/workflow/status.md` (line 16) and `docs/reference/cli-internal.md` (line 17), after loading `docs-writing`. Test both in `tests/docs.test.ts`, reading the page as the test of the `lunamill pr uncovered` row does: the paragraph says "a session left its pull request a draft" and not "a build in the cloud left", the `lunamill pr draft N` row follows the `lunamill pr ready N` row, and the `lunamill pr open` row names `--draft`. Red first.

## 5. The rules and the skills

- [ ] 5.1 `rules.md`: a and b. Read both sections whole after the change: no sentence says a local session only skips a step, and the cloud section does not restate a.
- [ ] 5.2 `skills/lunamill-build/SKILL.md`, step 6: c. `skills/lunamill-trace/SKILL.md`: d.
- [ ] 5.3 Run `node bin/lunamill.js sync` and commit the sources and the copies together. `lunamill gate` fails when a copy differs.

## 6. The specs

- [ ] 6.1 `lunamill specs new 239`, with `pr-draft` new and `board-sync-trigger` and `docs` modified, each line as the Spec above has it. `lunamill specs finish 239` folds them in, in the same pull request, and `lunamill specs check` passes.

## 7. Verify

- [ ] 7.1 Map every Spec line, 1 to 17, to the test that exercises it, in the pull request's body, with each test's red run or its mutation. Name any line without a test and write it.
- [ ] 7.2 Run `lunamill-trace` on the change before the pull request is marked ready, or before `lunamill pr open` in the cloud, and fix what holds up.
- [ ] 7.3 `npm run format`, then `lunamill gate`. There is no end-to-end suite here, so nothing runs ten times. Coverage must not drop under the floors in `vitest.config.ts`.
