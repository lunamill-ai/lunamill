## 1. The next tickets

- [ ] 1.1 Write the picking as a function under `src/lib/`, with tests for lines 1 to 6: board order, key order with no board and with shared rank, no blockers recorded, a passed-over ticket with one and with two blockers, fewer than asked, and none. Each test is seen failing first.
- [ ] 1.2 Add `lunamill ticket next COUNT` to `src/ticket.mts` and `src/commands-list.mts`, as a machine's command, with `next: "COUNT"` in `TICKET_ARGS` and `next` in `USAGE`, and with tests for lines 7 and 8 and its exit codes. `tests/cli.test.ts` already fails on a case that is not registered.

## 2. Refining several

- [ ] 2.1 Add `batch` to `Clock` and `parseClock`, with a test that a clock without it reads as today.
- [ ] 2.2 Let `lunamill ticket refining` take several keys, with `refining: "N..."` in `TICKET_ARGS`, and with tests in `tests/` beside the existing `refining` tests, using `tests/memory-tickets.ts`, for lines 9 to 13 and 22: each pass-over, a ticket waiting on a reply joining, a key given twice, none joined, one joined of several leaving no batch, and one key unchanged.
- [ ] 2.3 Test line 23: a cost-note command in a batch closes a window with no ticket and keeps the batch, and `claim` and one-key `refining` drop it.

## 3. Tying an agent to its ticket

- [ ] 3.1 Add the record of which agent works for which ticket, read and written under the session's lock, with tests.
- [ ] 3.2 Add `lunamill guard agent`, with tests in a new `tests/guard-agent.test.ts` for lines 14 to 17, giving it hook input shaped as "What it rests on" lists: a reader with a batch key, a reader with no line, with a key outside the batch, and with no batch; a readiness agent in a batch without the line; any agent naming a key outside the batch; and any other agent. Check the refusal's text and exit code 2.
- [ ] 3.3 Add the hook to `factoryHooks`, and update the exact lists in `tests/sync.test.ts` and the removal in `tests/remove.test.ts` (line 19). Make `hasFactoryHooks` ask for each entry by matcher and command, with a test that settings holding every hook but this one do not have Lunamill's hooks, and that `lunamill doctor` then fails. Run `node bin/lunamill.js sync` and commit `.claude/settings.json`.
- [ ] 3.4 Add the reader's refusal to the guard, with tests for line 18: each allowed command passes, `label N --was-removed spec` among them, `edit`, `comment`, `refining`, `repositories --set`, `lunamill pr comment`, and `lunamill follow-up` are refused, and the same commands from the session itself and from another agent pass.

## 4. Each ticket's cost

- [ ] 4.1 Let a cost be measured for some agents' requests, and leaving some out, with tests on transcripts that hold two agents' requests and the session's own.
- [ ] 4.2 Test lines 30 and 31 through `lunamill ticket refined N` and `lunamill ticket cost N`: in a batch each ticket's note holds its own agents' spend and no other, a second note adds only what came since, and a note measured by time on another ticket leaves those requests out. Test line 32: in a batch the note's text is printed after `posted`, and with one ticket only `posted` is. Update the `ticket-record` spec's "A cost note is a running total".
- [ ] 4.3 Record a tied agent's run at `reviewers stop`, and nothing at `start` in a batch, with tests for line 20, the reader left out.

## 5. What is sent

- [ ] 5.1 Add the agent's session ID to `packages/telemetry/src/ids.mts`, with a test in `tests/telemetry-ids.test.ts` that it is a UUID, the same for the same session and run, and different for another.
- [ ] 5.2 Send a tied agent's requests, working time, and runs under its own session, with tests for lines 26 to 29 on a session with one tied agent and one that is not. `tests/telemetry-session-fixture.test.ts` must pass unchanged.
- [ ] 5.3 Close each tied agent's window with the session's, in `takeCost`'s `close`, `startClock`, `endSession`, and `sweep`, with tests for lines 24 and 25: one window for each close, none for an agent with no new entry, a continued agent's second window starting where its first ended, and no two windows of one session ID overlapping.
- [ ] 5.4 Replay a batch against the dashboard's rule. In a test, take the events of a session with two tied agents on two tickets and place each request by `session` and `start < at <= end`, as lunamill.ai does: every request of each agent lands on its own ticket, and the session's own on none.

## 6. The reader, the skill, and this repository's own

- [ ] 6.1 Write `agents/lunamill-ticket-reader.md` and add it to `CORE` in `tests/sync.test.ts`. `tests/front-matter.test.ts` and `tests/boundary.test.ts` read it.
- [ ] 6.2 Add "Several tickets" to `skills/lunamill-refine/SKILL.md`, as "What the skill's new section says" lists. `tests/runs.test.ts` checks the skill still ends with its own `lunamill skill end`.
- [ ] 6.3 Add "Run by a reader" to `.claude/skills/dx-first/SKILL.md`. The reader does steps 1, 2, 4, and 7, writes `.dx-first/N/draft.md`, posts nothing, and hands back `result: first` with that path. The session that started it then posts the draft as the comment "Nobody in the session" describes, ending `<!-- dx-first: draft -->`, runs `lunamill ticket waiting N`, and renders and gives the owner the page as step 0 says. A later `/dx-first N` or a build finds that comment, as `CLAUDE.md` already says. Add the line to "Refining: this repository" in `CLAUDE.md`.
- [ ] 6.4 Run `node bin/lunamill.js sync` and commit the copies.

## 7. The docs and the model

- [ ] 7.1 Add the section to `docs/workflow/refine.md` and the rows to `docs/reference/cli-internal.md` and `docs/reference/skills.md` (lines 33 and 34). Load the `docs-writing` skill first, and have `docs-reader` read the changed section.
- [ ] 7.2 Add the facts and the line to `packages/telemetry/MODEL.md`.

## 8. Verify

- [ ] 8.1 Start the specs with `lunamill specs new 208`, and map every Spec line to the test that exercises it: 1 to 8 to group 1, 9 to 13 and 22 and 23 to group 2, 14 to 19 to group 3, 20 and 30 to 32 to group 4, 21 to 2.1, 24 to 29 to group 5, and 33 and 34 to the docs tests in the gate. Name any line without a test, and write it. Lines 26 to 29 are a new capability, and they change what `telemetry-requests`, `telemetry-runs`, and `telemetry-session-send` say of an event's session and of an agent's working time: read those three, and write each line they change as modified.
- [ ] 8.2 Prove each new test can fail, by its red run or one mutation.
- [ ] 8.3 Run a real batch, in a session on a machine, on three scratch tickets in a scratch repository: one with no question, one with one question, and one closed. Put the session's messages beside the transcripts in `## Proposed docs` in the pull request, and the `lunamill status` lines that show each ticket's Cost. Archive the scratch repository after.
- [ ] 8.4 Trace the change with the `lunamill-trace` skill before the pull request is marked ready: it changes a skill, an agent, a hook, and the guard.
- [ ] 8.5 Fold the specs in with `lunamill specs finish 208`, then run `npm run format` and `lunamill gate`. There is no end-to-end suite here.
