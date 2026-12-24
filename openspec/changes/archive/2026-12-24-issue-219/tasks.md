# Tasks

## 1. The comment and the commands

- [x] 1.1 The lines: parse, add, `--same-as` with its earliest note, the same words twice, and a person's edits. Verify with unit tests in `tests/corrections.test.ts`, on strings alone, for lines 1 to 5, 8, and 15.
- [x] 1.2 The record's marker. Verify in `tests/tickets-github.test.ts` that the entry is read back, that `lunamill ticket answers` leaves it out, and that a ticket's state and cost don't change with it.
- [x] 1.3 `lunamill corrections add N` and its messages, over `tests/memory-tickets.ts`. Verify each line it prints and each exit code for lines 1, 5, 8, 9, and 16.
- [x] 1.4 `lunamill corrections list`, printed through `into` in `tests/printed.ts`, and its row in the usage. Verify lines 17 and 20.

## 2. The session

- [x] 2.1 The session's file, and the counts. Verify lines 6 and 7: the third stops, the fourth does not, two problems count apart, and another session's notes don't count.
- [x] 2.2 Where a note with no N goes. Verify each case of lines 10, 11, and 12.
- [x] 2.3 The move, from `ticket claim`, `ticket refining`, and `pr open`. Verify lines 13 and 14, with standard output compared before and after, and a failed write that leaves the notes kept.

## 3. The cloud, and the reader

- [x] 3.1 What a session may ask for. Verify in `tests/handoff.test.ts` and `tests/handoff-requests.test.ts` lines 18 and 19: the run's own ticket, another, none, each kind of run, and no stop at the third.
- [x] 3.2 Publish. Verify in `tests/session-publish.test.ts` line 22, on a ticket, on a pull request with none, after a refused push, and with a `--same-as` that names nothing.
- [x] 3.3 The reader's guard. Verify line 21 in `tests/guard-reader.test.ts`.

## 4. The rules and the docs

- [x] 4.1 `rules.md` and `lunamill-address-review`, then `node bin/lunamill.js sync`, both committed. Verify with the "Lunamill files in step" check in the gate.
- [x] 4.2 The docs pages, from "Proposed docs". Verify with the docs tests, by running `docs-reader` on `docs/workflow/corrections.md`, and line 23 by a test that the page is there and `docs/workflow/README.md` links it.
- [x] 4.3 The two word limits, each test seen red once with a lower limit, and the bullet in the `docs-writing` skill. Verify lines 24 and 25.
- [x] 4.4 Run `lunamill-trace` on the change to the rules, before the pull request is marked ready.

## 5. Verify

- [x] 5.1 Map every Spec line to the test that checks it, and write any that is missing.
- [x] 5.2 Compare the comment, the commands' output, and "Proposed docs" side by side in the pull request.
- [x] 5.3 Run `npm run format` and `lunamill gate`.
