# Tasks

## 1. Tests, the typecheck, and the build read the telemetry source (item 3)

- [ ] 1.1 Write a test that fails while vitest resolves `@lunamill-ai/telemetry` elsewhere: import it by name and `../packages/telemetry/src/index.mts`, and expect `validateEvent` of one to be the other's. See it fail first, which it does with a `dist` of any age.
- [ ] 1.2 Add the alias to `vitest.config.ts` and `paths` to `tsconfig.json`; the test of 1.1 and `tests/telemetry-session-fixture.test.ts` pass, and `npx tsc --noEmit` passes, in this worktree with the main checkout's stale `dist`.
- [ ] 1.3 Remove the `tsc` step and its comment from `build()` in `scripts/build-binary.mts`. `npm run binary-check` passes where the machine has the Bun `.bun-version` names; elsewhere CI's run of it on the draft is the check, and the pull request says which.

## 2. The sweep re-reads after runs are read differently (item 2)

- [ ] 2.1 In `tests/session-end.test.ts`, a session swept with another reading, transcripts unchanged: `session-end`'s sweep sends a `run.ended` at the new end, and nothing taken again, and the record then keeps both readings. Red first.
- [ ] 2.2 The same session with this reading among those its record keeps is left alone, and the sweep a command makes before its send leaves it alone without it.
- [ ] 2.3 A record with a `sweptAt` and no `sweptWith` is re-read by `session-end`'s sweep.
- [ ] 2.4 A session whose transcripts were written since it was swept is swept as today, and its record then keeps this reading alone.
- [ ] 2.5 The reading: the version when run as a single file, a hash that changes with the content of `runs.mts` from a checkout, and the version when the file cannot be read, each with what it reads stubbed.
- [ ] 2.6 Add `runsReading`, `sweptWith`, and the option on `sweep`; 2.1 to 2.5 pass.
- [ ] 2.7 `lunamill specs new 187`, and fold lines 12 to 15 into `telemetry-session-send`.

## 3. The hook in a worktree session (item 1)

- [ ] 3.1 In `tests/session-start.test.ts`, with a clone, its remote, and a `git worktree add`, built once through `builtOnce()` from `tests/built-once.ts` since each test changes it: one test each for lines 2 to 7 and 9, each failing first. Line 8's order is one more: a main checkout on another branch with uncommitted changes prints line 4's, and a fast-forward that brings a newer `package-lock.json` is followed by the `npm ci` line.
- [ ] 3.2 Line 1: input with no `cwd`, with `cwd` in a subfolder of the main checkout, with `cwd` in another repository, and a hook run in a linked worktree with `cwd` in another, each print what the hook prints today.
- [ ] 3.3 Line 10, on `mainCheckoutLine` with a git that fails one command and answers the rest from the real clone, once for each of the four checks: it returns null, and `fastForward` is not called. Then once through `main`, with `Deps.git` failing `status --porcelain` in the main checkout: the output has no line of 3 to 7, the main checkout's `HEAD` has not moved, and the state block, the tickets' state, and the exit code are what they are without the failure. Each fails first, against a check that reads its output without its `ok`.
- [ ] 3.4 Line 4's words: a main checkout made at a path with a space, and one with a single quote, each print a command that, run through `sh -c`, does what it says, and a sentence with the path as it is. A path with none of them prints as the transcripts under `## Proposed docs` show. `shellWord` alone, on a branch name with a `$`.
- [ ] 3.5 The order of work, through `main` in a worktree session whose main checkout is behind, with `stale`, `tickets`, and `fastForward` each noting when it ran: `stale` and `tickets` both ran before `fastForward`, and the output is the state block, line 3's line, the `npm ci` line, then the tickets' lines. Red first, against a `main` that fast-forwards before either. It returns the code `tickets` gave.
- [ ] 3.6 Line 16: at a start that fast-forwards, with `stale` giving a message and `tickets` giving a line with `config` set, neither prints. With no fast-forward, once not behind and once on a line of 4 to 6, both print. After a fast-forward, tickets' lines with `config` not set print.
- [ ] 3.7 In `tests/status.test.ts`, `hookOutput` with the deps its `main --hook` tests use: it gives the lines those tests see printed and `config` false, and with settings that throw a `SettingsError`, that message as its one line and `config` true. `status --hook` prints what it printed.
- [ ] 3.8 Read stdin once in `run()`, add `cwd`, `git`, and `fastForward` to `Deps`, change `tickets`, and add the worktree test, the state block from the worktree, `shellWord`, `mainCheckoutLine`, `hookOutput`, and the exit at the end of `run()`; 3.1 to 3.7 pass, and so does the test that the hook makes the session's record from its input.
- [ ] 3.9 Docs of line 11, then `docs-reader` on the new section; fix its findings.
- [ ] 3.10 Fold lines 1 to 11 into a new `worktree-session` spec, and line 16 into `settings-lock`, in place of "The session-start hook on a stale lock".

## 4. Verify

- [ ] 4.1 Map each of lines 1 to 19 to the test that exercises it, and write any missing.
- [ ] 4.2 In a scratch clone of a local bare remote, with `git remote set-head origin main` and a `git worktree`, as `cloned()` in `tests/session-start.test.ts` makes one, run the hook as Claude Code does: from MAIN, `CLAUDE_PROJECT_DIR=MAIN LUNAMILL_SOURCE=THIS_BRANCH node THIS_BRANCH/bin/lunamill.js session-start`, with `{"cwd":"WORKTREE"}` on stdin. Once with the main checkout one commit behind and clean, and once behind with an uncommitted change, and put both outputs beside the transcripts in the pull request's "Mockup and result". Then time the hook in this worktree itself, where the config loads and the 20-second limit starts: `echo '{}' | node bin/lunamill.js session-start` ends when its last line is written, not 20 seconds after.
- [ ] 4.3 `lunamill specs check`, then `lunamill gate`.
- [ ] 4.4 Before the pull request is marked ready, run the `lunamill-trace` skill: `session-start.mts` and `session-end.mts` are among the code "Changing the process: this repository" names, and item 1 changes which copy of the skills a worktree session follows.
