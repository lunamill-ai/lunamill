# Design

## Where it goes

- `src/lib/runs.mts`: lines 9 to 11, in the `Bash` branch of `runsIn` where `endMarksIn(commands)` is called. Lines 1 to 3 need one new exported function here, `opener(files, where, since)`: the start of the innermost skill open at the transcript's end that started after `since` and has no incoming message after its start, or null. It uses `runsIn` with `final` false for the runs, and reads the entries for the messages.
- `src/ticket.mts`, `startClock`: asks for the opener inside the lock, after reading the clock, and uses its start minus 1 ms in place of `now` for both the closed window's end and the new clock's start. `Sessions` (the `d.sessions` dependency) gains `opener(session, since)`, which `machineSessions` in `src/telemetry/session-send.mts` fills from `sessionTranscripts(projectsDir(env), session)` and `whereFor(mainCheckout(), env)`. It returns null, and never throws, when the transcript is missing or unreadable. It must not sit behind `recording(env)`: line 4.
- `src/lib/clock.mts`: `Clock` gains `prRepo?: string | null`, kept by `parseClock` when it is a string.
- `src/ticket.mts`: `Window` gains `repo?: string | null`. `takeCost`'s `close(repo, name)` sets the closed window's `repo` to `repo`, and writes `prRepo: repo` to the clock when `named.pr` is not null, and null otherwise. `startClock` sets the closed window's `repo` to `clock.prRepo` when `clock.pr` is not null and to `d.repository` otherwise, and writes the new clock with `prRepo` null.
- `src/telemetry/session-send.mts`: `workEvent` takes `w.repo ?? o.repo`. `endSession` and the sweep set `repo` to `clock.prRepo` when `clock.pr` is not null, and leave it unset otherwise.
- Specs: `lunamill specs new 205`, then the deltas for `telemetry-windows` and `telemetry-runs`.

## Contracts

- No event's schema changes. `session.work`'s `repo` already exists.
- The clock file gains one optional field, `prRepo`. A clock without it reads as before.
- The edge is the opener's start minus 1 ms because the dashboard files a run under the window with `start < run start <= end`: a run that starts at a window's end belongs to the earlier window.

## States

- A session with no clock: unchanged. The clock starts at first seen and no window closes.
- A running clock and an opener: line 1.
- A running clock and no opener: line 2.

## Edge cases

- An opener whose start minus 1 ms equals the clock's start: the closed window ends at its start and sends nothing, as "One event for each window" already says.
- A typed skill, such as `/lunamill-build 194`: its `user` entry is its start, so it is not a message after it (line 3).
- A compaction summary or a task notification between the skill's start and the command is a `user` entry that is not `isMeta`: the edge is now, as today. That is the safe side.
- The command's own tool call may not be in the transcript when it runs. Entries a second or more old are, and the opener started 9 seconds or more before in every measured call.
- `grep -c "ended x" FILE` and `cat` of a log hold no `skill end` in their command: line 11.
- A background call's result is Claude Code's notice, not the command's output: line 10 reads the input's `run_in_background`, which all 6 background marks on this machine carry.
- A ticket key in a workspace clone is written `owner/name#N`, and the clock's reader already gives it in the running checkout's form, so line 7's repository and the ticket's key agree.

## Risks and rollback

- A wrong opener would move a stage's start earlier than it should be. Line 2's conditions are the guard, and reverting `startClock` to `now` is the rollback.
- A result that holds `ended NAME` from something other than the mark would end a run early. Line 11 is the guard.

## Dependencies

- None. No owner-only step.
