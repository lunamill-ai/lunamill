# Tasks

## 1. The site, in lunamill-ai/lunamill.ai

- [x] 1.1 Add the entry to "Usage reporting" in `apps/site/docs-build/contents.ts`, and the sixth page to `apps/site/tests/contents.test.ts`, seen failing first. In `apps/site/tests/compile.test.ts`, beside the early-access cases, one test with made-up pages: an early-access section that lists a `{ file, label }` entry shows it under its label with the badge when the page is there, and leaves it out when it isn't. Lines 40 and 41.
- [x] 1.2 `npm run check` passes with the page not in `docs/`, which is how `main` stands.

## 2. The key, in lunamill-ai/lunamill

- [x] 2.1 `telemetry` in `Settings`, `SETTINGS_KEYS`, `SHORT`, the parser, and `settings.schema.json`. In `tests/config.test.ts`, beside the `pr-review` cases: written nowhere is `enabled: true` and `detail: skills`; each one-line form; the block; a preset's `false` under the file's `true`, and under the file's `detail` alone; and each fault's message, `off`, an empty block, and `{}` included. Lines 1 to 5 and 7.
- [x] 2.2 `lunamill config get telemetry`, `telemetry.enabled`, and `telemetry.detail`, beside the `pr-review` cases. Line 6.
- [x] 2.3 `lunamill config explain` and the lock print the block with each mark, where explain's marks are tested, and the test of explain's order gains `telemetry`. Line 33.
- [x] 2.4 Run `node bin/lunamill.js sync` here and commit what it changes: `.lunamill/config.lock` gains the `telemetry` lines.

## 3. The gate

- [x] 3.1 `repositorySays`, in `tests/telemetry.test.ts`, on a temporary repository with a synced lock: `on` with each `detail`, `off`, `none` for a folder with no config file, `unreadable` with the lock's message for a missing and for a stale lock, and that `own` false ignores `LUNAMILL_LOCK`.
- [x] 3.2 `emit`, under "emit" there: with a key and a root that is off or unreadable, no queue file is written and the stubbed `fetch` is never called; with it on, it sends as today. With a root that holds no config file, it sends as today. Lines 8 to 11.
- [x] 3.3 `emit` with `stages`: stub events of each type in, and what reaches the queue has no `run.started` or `run.ended`, the request with `agent` null, and every other event as given; the caller's request still has its `agent`; and a call whose every event is dropped still sends what waited. Lines 13 and 30.
- [x] 3.4 `record`, `recordPull`, and `recordReadyMoves` read nothing from the code host or the ticket system in a checkout that is off, tested with stubs that throw when called. Line 8.
- [x] 3.5 `recordRun` and `sendPull`, beside "a cloud run's events": with `LUNAMILL_TELEMETRY_TOKEN` set, a hand-off `dir` holding `out/cost.json` and `out/usage.json`, and the working directory a repository that is off, nothing is sent, no `unsent` folder is made, and no line is returned; with it on, it sends; with `stages`, the run's events hold no run and no agent. Lines 13 and 19.

## 4. A session's events

- [x] 4.1 In `tests/telemetry-sessions.test.ts`, beside "the moment a session sends from": `sendingFrom` is null for a record marked `off`; `found` on each answer, with and without `lifts`, by the record's file before and after; `readRecord` refuses a `namesFrom` that is no date and reads a record without the new fields; a record with no `repo` takes none from another repository's checkout. Lines 22 to 25, 27, and 28.
- [x] 4.2 In `tests/session-end.test.ts`, beside "the sweep before session-end's send": a command in repository A, on, with records for three quiet sessions of repository B, off. Nothing of B's is read, by a `read` that throws, or sent, each record is marked `off`, B's lock is read once, and A's own session is sent. This is the test of the gap, seen failing on `main` first. Lines 21 and 22.
- [x] 4.3 The same from a checkout of the session's own repository that is off: its own session is not read or sent and is marked, and the quiet session of a repository that is on is sent. Lines 20 and 21.
- [x] 4.4 A session marked `off`, then found on by one of its own: only events dated at or after that moment are sent, a `session.work` window is cut at it, and `firstSeen` is what it was, through `lunamill session-end`'s `main` and through a command's `send`. A sweep that reaches the marked record first reads no lock and no transcript, and leaves the mark. Lines 23 and 24.
- [x] 4.5 `recordOf` marks a session found off on a machine with no key, takes the mark off when it finds it on, reads no transcript either time, and changes no other field. Lines 22, 24, and 29.
- [x] 4.6 A session found unreadable, by its own send and by a sweep, then on: the record's file is the same in between, and everything from the moment it sends from is sent after. Through `lunamill session-end`, the clock is as it was while unreadable. Line 25.
- [x] 4.7 A session found with `stages`: its record is marked, and its send holds no run and no request with an agent, also from a sweep run once the config says `skills`. Found with `skills` by one of its own: no run that started before is sent, a request made before goes with `agent` null, and a run and a request after go whole. Lines 27, 28, and 30.
- [x] 4.8 A session sent under `stages`, with the stubbed app taking every event: its record gets `sweptAt`, and the next sweep reads none of its transcripts. Seen failing with the names left out in `emit` alone.
- [x] 4.9 A record whose `root` is gone, or holds no config file, is sent as today. Line 26.
- [x] 4.10 A session whose record names repository A, on, and a command of it run in a checkout of repository B, off, through a command's `send`: the session's requests, `session.working`, and runs are sent under A, no `session.work` is, the record gains no mark, and the command's own `ticket.status` is not recorded. Seen failing with the root taken from the command's checkout. Lines 8, 20, and 42.
- [x] 4.11 The other direction, A off and B on: no transcript of the session is read, none of its events is sent, the record is marked `off`, and the command's own `ticket.status` is sent. The same with `LUNAMILL_LOCK` naming B's lock in the command's environment. Lines 8, 20, and 22.
- [x] 4.12 A command run in a worktree of A whose lock says `false`, with A's main checkout on: the session is found off, from the worktree's lock. Line 20.
- [x] 4.13 Windows, in `tests/ticket.test.ts`, `tests/pr.test.ts`, and `tests/session-end.test.ts`, seen sending a `session.work` that names B on `main` first. With B off: a cost note and a `claim` run in B's checkout, with a tied agent, and `lunamill pr cost` in B followed by a `claim` in A, by `lunamill session-end`, and by another session's sweep, each restarting the clock. With B on, each is sent as today and the clock has no `prQuiet`. After the session's end with everything else taken, its record has `sweptAt`. Lines 42 and 43.

## 5. The commands

- [x] 5.1 `lunamill telemetry status` and `flush`, through `run("telemetry", …)` with `out` and `err` captured: the off line, the order against the environment and the key, the unreadable lock with nothing added to its message, outside a repository, and `flush`'s refusal on both. Lines 14 to 18.
- [x] 5.2 A queue holding an event from before, sent by a send from another repository. Line 12.
- [x] 5.3 `lunamill telemetry report`, in `tests/telemetry-report.test.ts`: with `telemetry` false in what `open` returns, every reader throws when called, nothing is sent, and it prints the line and returns 0, with and without `--pr`, and in GitHub Actions with kept runs. Line 31.
- [x] 5.4 `lunamill pr ticket` refuses, beside its test for telemetry off. Line 32.
- [x] 5.5 `lunamill doctor` prints neither line, in `tests/doctor.test.ts`, beside the key's cases. Line 37.
- [x] 5.6 In `tests/init-usage.test.ts`: a personal repository whose config, or whose preset, turns telemetry off, in either form, is not asked, and no key is requested, on a first run included. Line 34.
- [x] 5.7 In `tests/init-org.test.ts`: a preset that turns it off is not asked; with the secret stored, the `usage` row reads line 36's text; with none stored, nothing about usage is printed. Lines 35 and 36.

## 6. The docs

- [x] 6.1 Write `docs/reference/config/telemetry.md` from "Proposed docs", and make the four edits and the one sentence of line 39. In `tests/docs.test.ts`, the early-access test also reads the new page's third line, seen failing first. The docs tests pass, the two under "Docs" above included. Lines 38 and 39.
- [x] 6.2 Search `docs/` and `README.md` for `lunamill telemetry status` and `Telemetry is off`, and change each transcript or table that would now differ.
- [x] 6.3 `docs-reader` reads the page, and the pull request says what it found.

## 7. Verify

- [x] 7.1 Map each Spec line, 1 to 43, to the test that exercises it, and write one for any line without. The page's wording and each transcript are checked by the "Mockup and result" comparison.
- [x] 7.2 Each new test seen failing first, by its red run or one mutation.
- [x] 7.3 `lunamill specs finish 153`, then `lunamill specs check`.

## 8. The gate

- [x] 8.1 `lunamill gate` passes in each repository. Neither pull request adds an end-to-end spec: lunamill.ai's existing browser tests visit every listed page, and leave out one that isn't built.
- [x] 8.2 `src/config.mts`, `src/init.mts`, `src/init-org.mts`, and `src/session-end.mts` are among the files "Changing the process: this repository" names. Decide by that section whether skipping init's question counts as altering when a step runs, run `lunamill-trace` if it does, and say which in the pull request.
