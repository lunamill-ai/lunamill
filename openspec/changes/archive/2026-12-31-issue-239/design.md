# Design

## As built

- **`settings` and `startSync` are required in `Deps` of `src/pr.mts`,** so a caller that leaves either out fails the type check, in place of a sync that is skipped without a word.
- **The function both commands call is `syncBoards` in `src/ticket.mts`.** It takes a function that names the repositories, called only once the settings call for a sync.
- **The rules also say a trace that is due runs before the draft is left to its owner,** which the trace of this change found missing.

## Where it goes

- `src/lib/work-status.mts`: `OWNER_MARK` is here since #233's build, with `reviewSession`, which reads it. Add a pure `withOwnerMark(body)` beside it: the body unchanged when it includes the mark, otherwise `body.trimEnd()`, an empty line, the mark, and a final newline. Publish's `open` in `src/session-publish.mts` builds its own list of marks and stays as it is.
- `src/pr.mts`, `case "open"`: refuse `--ready` with `--draft` before anything is read or created, by throwing, as the case's other refusals reach the `catch` in `main`. With `--draft`, create with `withOwnerMark(body)`. `refuseBareTags` and `moveCorrections` keep getting the file's own text.
- `src/pr.mts`, a new `case "draft"`: `p.get(N)`, then lines 4 to 8, with `p.setBody`. Lines 7 and 8 print through `d.out` and return 1, as `ready`'s refusal does. Add it to the header comment and to `USAGE`.
- `src/commands-list.mts`: add `"draft"` to `PR_STEPS`. Its arguments default to `N`, and `pr` commands are read by a machine, so its lines are plain.
- `src/handoff/requests.mts`: add `"pr draft"` to `WRITES`, and no entry to `RULES`. `intercept` in `src/handoff/index.mts` then refuses it with line 10's words. Without the `WRITES` entry the command would run in a cloud session as it does anywhere else.
- The sync: `main` in `src/ticket.mts` holds the condition for starting it (a board or statuses in the settings), `homeOf`, and the `? the board updates at the nightly sync` line. Move what `lunamill pr draft` needs of that into one exported function both call, so the condition and the line have one copy. `src/pr.mts` already imports from `src/ticket.mts`. `Deps` in `src/pr.mts` has a `runner` for the current repository alone and no settings: add a settings read and a `startSync` for a named repository, wired up as `src/ticket.mts` does. The tickets a description links are `linksIn(body)` of the settings' ticket system, `closes` and `partOf`, as `moveCorrections` in `src/pr.mts` reads them.
- `docs/workflow/status.md` and `docs/reference/cli-internal.md`: the exact text for lines 16 and 17 is under "The docs lines that change". Load the `docs-writing` skill first. `docs-reader` applies when a change that is not small adds or rewrites a section of a page: say in the pull request what its read found, or why it was skipped.
- `rules.md`, `skills/lunamill-build/SKILL.md`, and `skills/lunamill-trace/SKILL.md`: the sources, changed as a to d say, then `node bin/lunamill.js sync`. Never edit the copies.
- The specs: `pr-draft` is new. `board-sync-trigger` gains lines 14 and 15 beside "A recording command starts the sync", whose own lines stand. `docs` gains lines 16 and 17. `publish`, `handed-over`, `status`, and `terminal-color` do not change: read `publish`'s "One opened with `lunamill pr open --draft` stays a draft" and `handed-over`'s "A write in a session" to see they still hold.

## Contracts

- The mark: `<!-- factory: owner-marks-ready -->`, exactly, from `OWNER_MARK`. Never a second copy of the string.
- `lunamill pr open ... [--ready|--draft]`: exit 0 and the number, or exit 1.
- `lunamill pr draft N`: exit 0 with `#N stays a draft for its owner to mark ready.`, or exit 1 with one of lines 7 to 9's.
- The sync is started with the runner's `startSync(branch)` on the default branch of the ticket's repository, as `startSync` in `src/ticket.mts` does.
- No setting, no environment variable, no telemetry event, and no new code host method.

## States

A pull request is open or not, a draft or not, and its description has the mark or not. Only an open draft with the mark counts, in `reviewSession`. `lunamill pr open --draft` and `lunamill pr draft N` add the mark. Nothing removes it but a person editing the description. Marking ready and making a draft again move it out of and back into counting, and both start the board sync already.

## Edge cases

- A body file that already holds the mark: `withOwnerMark` adds no second one.
- A description that ends with the watcher's `<!-- session-watching: TIME -->`: the mark goes after it. `withWatchMark` in `src/pr-watch.mts` takes its own line out wherever it is and adds it at the end, so the two do not disturb each other.
- `lunamill follow-up` adds its section after the description as it stands, so the mark stays.
- The watcher writing between the read and the write of `lunamill pr draft`: line 6. One check, one more write, and no third.
- A pull request that closes several tickets, or is part of one in another repository: line 14 starts each ticket's repository's sync once.
- A ticket with two open pull requests, one marked: it shows its session until both are, as #233's criterion 4 has it. Nothing to build.
- A draft a build in the cloud opened, marked from a machine: Publish's `settle` leaves it a draft. Nothing to build.
- A repository with no ticket system: the description links no ticket, so no sync starts.
- `lunamill pr draft` run by a reader of `lunamill-refine`: `src/guard-reader.mts` refuses every `lunamill pr` command already.

## Risks and rollback

- A card that says "Waiting on you" for a draft its session will still mark ready, if a session adds `--draft` where it should not. The rules and the build skill name the cases, and the trace reads them. First thing to change: the text of a to c.
- A mark lost to the watcher leaves the ticket showing its session, as today. Running `lunamill pr draft N` again fixes it.
- The sync not starting leaves the board a day behind, and the command says so.
- Rolling back is reverting the pull request. Marks already written stay in descriptions and count as #233 reads them, which is what a cloud build's do.

## Dependencies

- No owner-only step.
- Build order: it waited on #233, closed since 2026-12-25. Nothing open waits on this one.
