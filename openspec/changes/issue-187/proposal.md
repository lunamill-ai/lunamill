# Proposal

From [lunamill-ai/lunamill#187](https://github.com/lunamill-ai/lunamill/issues/187), whose "Proposed docs" holds the approved transcripts and docs section.

## What and why

Three things noticed while building #185, in pull request #186, and not fixed there. They are unrelated to each other, and each can be fixed alone.

## 1. A worktree session follows the main checkout's skills, not its own

Claude Code loads a repository's skills from the main checkout, as the "Base directory for this skill" line in a transcript shows, so a session in a worktree follows whatever `.claude/skills` the main checkout holds. A session whose worktree was on 0.1.30 ran the 0.1.29 instructions of `lunamill-refine`, because the main checkout had not been pulled since the update merged. Nothing tells the session, or the owner, that the skills it follows are older than the branch it works on.

## 2. A fix to how runs are read never reaches a session already swept

The sweep in `src/telemetry/session-send.mts` leaves a session alone once it has swept it, until its transcript is written again. So when `runsIn` in `src/lib/runs.mts` changes where a run ends, the sessions sent before the change keep the old end on app.lunamill.ai, though the app would take a later one.

After #185's fix, three sessions on one machine still held five runs of Lunamill's skills sent as a few seconds long. They were corrected by hand, by running `endSession` on each session's record from a script, which sent one later `run.ended` for each run. No command does that.

## 3. Tests and the commit guard fail after a pull until npm ci

`packages/telemetry/dist` is built only on `npm ci`, and the tests and the typecheck import the built package. After a pull that adds an export, such as the IDs in `packages/telemetry/src/ids.mts`, `tests/telemetry-session-fixture.test.ts` fails with "o.ids.requestId is not a function" and `npx tsc --noEmit` fails in the commit guard. It happens in the checkout, and in any worktree with no install of its own, which borrows the checkout's `node_modules`.

## Decisions

- **One ticket or three:** one ticket and one pull request, a commit for each item (owner, in the session).
- **What the hook does when a worktree session's main checkout is behind:** fast-forwards it when that is safe, and otherwise says why and what to run (owner, in the session).
- **What counts as behind:** any commit of the default branch on the remote that the main checkout's `HEAD` lacks, whether or not `.claude/` changed (owner, in the session).
- **The state block in a worktree session:** shows the worktree's `git status`, not the main checkout's (owner, in the session).
- **How a worktree session is told:** by the hook input's `cwd`, a field every hook gets, against the folder the hook runs in, which is `CLAUDE_PROJECT_DIR`. Claude Code's docs say a desktop-app worktree session loads its skills, agents, and hooks from the main checkout, runs its hooks there, and gives the worktree as `cwd`, and that a skill whose file changes is reloaded within the session (https://code.claude.com/docs/en/worktrees.md, https://code.claude.com/docs/en/skills.md, read again on 2026-12-24).
- **Only when the folder the hook runs in is the repository's main checkout.** A session started in one worktree that moves to another has a `cwd` that differs too, and every line here says "the main checkout", so the hook checks that it is in one before it says so.
- **A check that fails says nothing.** When one of the git commands that decide between lines 3 to 6 fails, the hook prints none of those lines and merges nothing. A failed command reads as empty, and an empty answer would otherwise pass for "no uncommitted changes" and let the fast-forward run.
- **A path the shell would split is quoted in the command,** and only then, so the transcripts under `## Proposed docs` stay as they are and a main checkout at `/home/you/my code` still gives a command that works when pasted. The sentence before the command names the path as it is.
- **Everything that loads a module late runs before the fast-forward.** From a checkout, as in this repository, the hook runs the main checkout's own source, and loads `config.mts`, `status.mts`, and what they load in turn only when it gets to them. After a fast-forward those would be new files beside modules already loaded from the old ones, and one that names an export the old lack fails to load, which the hook catches without a word: the session would start without its tickets' state. So the hook works the lock's line and the tickets' state out first and holds them, then fast-forwards, then prints everything in line 8's order: one process, one fetch, and nothing loaded once the files have changed.
- **After a fast-forward the hook says nothing about the config.** The line that says the lock is stale, and the line that stands in for the tickets' state when the config can't be read, were worked out from files the fast-forward has since replaced, so either could be false by the time it prints. Working them out again would judge the new lock with the code from before the pull, which is no better. The next command reads the lock as it is, and says so if it is stale. It is rare: a main checkout with no uncommitted changes, at a commit of the default branch, nearly always has its lock in step.
- **How the sweep knows runs are read differently:** from a reading of runs, kept in the session's record. For a Lunamill run from a checkout it is a hash of the content of `src/lib/runs.mts`. For a released single file it is its version: every module in a single file has the file's own address, so it holds no `runs.mts` to hash, and its code changes only with its version. A number bumped by hand would be forgotten, and a checkout's version is always `0.0.0-development`, where #185's stale ends happened.
- **A record keeps every reading that has swept it, not the last alone.** The records are one folder for the whole machine, whose repositories can name different versions of Lunamill, and one of them can run from a checkout. With only the last reading kept, each `session-end` in one repository would re-read every session the other's Lunamill last swept, in turn, without end. With all of them kept, each Lunamill re-reads a session once.
- **After an update, every session swept in the last 30 days is re-read once,** whether or not that release changed how runs are read, since a single file's reading is its version. It sends only what the new reading moved.
- **Who re-reads:** only the sweep `lunamill session-end` makes, which runs in the background, so no command a person types waits on re-reading 30 days of sessions after an update.
- **Tests and the typecheck read the telemetry package's source** (item 3), through `paths` in `tsconfig.json` and an alias in `vitest.config.ts`, each relative to the checkout's own root, so a worktree that borrows the main checkout's `node_modules` still tests its own source. A dry run on 2026-12-24, in a copy of `main` that borrowed the main checkout's `node_modules` and its built package from 2026-12-01, turned the failing `tests/telemetry-session-fixture.test.ts` and `npx tsc --noEmit` green. The CLI from a checkout already loads the source (`telemetryModule` in `src/telemetry/emit.mts`).
- **The single file bundles the telemetry package's source too.** Bun's bundler follows `paths` in `tsconfig.json`, so once item 3 adds it, the build takes `packages/telemetry/src`, not `dist`. That is the code a checkout's CLI already runs, so the step in `scripts/build-binary.mts` that compiles `packages/telemetry/dist` first goes, with its comment. `npm run binary-check` passed this way in the same dry run, with Bun 1.3.6; CI's run of it, with the Bun `.bun-version` names, is the check.
- **Track:** `spec`, for item 1's hook output and item 2's sweep. Item 3 changes only this repository's own checks and build, so its lines are acceptance criteria, not spec lines.
- **No blockers.** No open ticket changes `session-start.mts`, the sweep, the test configuration, or the build script in a way that has to come first: #153 and #202 touch files beside these, which is a merge conflict at most.
