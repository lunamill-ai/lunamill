# Tasks

## 1. Signing in

- [ ] 1.1 Add the sign-in module: the token from `LUNAMILL_BOARD_TOKEN`, or the App's, with the five permissions and no repositories named. Tests in `tests/poller.test.ts` or a new `tests/poller-sign-in.test.ts`, stubbing `fetch` and the clock as `tests/github-app.test.ts` does: the request's body, which variables win, a key with `\n` written out (lines 5 and 7).
- [ ] 1.2 Renew before the hour: a test that advances the clock past 50 minutes and sees a second token asked for, and one that sees none asked for at 30 (line 6).
- [ ] 1.3 The reasons: nothing to sign in with, a 401 on the key, any other refusal (lines 7 and 8). A test that no logged line holds the key or a token, with a key and a token of known text (line 9).

## 2. `LUNAMILL_SERVES`

- [ ] 2.1 `main` reads `LUNAMILL_SERVES`, with the four lines it exits on. Tests in `tests/poller.test.ts`, stubbing the environment and the answer to `users/NAME`: an organization, a personal account, a 404, and no answer, with and without a token, and `ACME` for `acme` (lines 1 to 4).
- [ ] 2.2 `hostedSettings` refuses a repository its organization's poller serves. Tests: a lock that pins `acme/lunamill-config` with `poller: true` for `Acme/billing`, the same pin with `poller: false`, and the same pin for `sam/shop`, which both poll (line 10).
- [ ] 2.3 `pollerStep` in `src/init.mts`, and its tests in `tests/init.test.ts`: a personal account's step, and one where the App reaches the repository, which names no token (line 11). `poller.Dockerfile` needs no change unless it names the variable.

## 3. The pass for an organization

- [ ] 3.1 The preset read through the code host at every pass, its `config from` line, and its reasons not to poll. Tests in `tests/poller.test.ts` with a stubbed `fetch`: a changed preset is used at the next pass, an unknown key does not stop it, each reason's words (lines 12 to 14 and 21 to 23).
- [ ] 3.2 Which repositories it starts, and each "left" line once. Tests: a repository with `own-server` that follows the preset is started with today's lines after its name; one with `github-action`, one with `manual`, one with no lock, one that follows no preset, another owner's that follows acme's, and one whose trigger can't be told are each left with their line, logged once over two passes and again after it changes. A lock that throws, one that does not parse, and a 404 for the repository are line 19's (lines 15 to 19).
- [ ] 3.3 A repository that can't be read, and the heartbeat, whose first comes an hour after the start (lines 19 and 20).
- [ ] 3.4 One test that runs the scheduled pass and the hosted pass over the same board, with one repository on each trigger, and sees each ticket started once (line 24).

## 4. What a repository is told

- [ ] 4.1 `withPoller` sets `pollerIn` for `own-server`. `neverRead`'s lines, in `tests/preset-sync.test.ts`: the four keys with `the poller acme hosts`, none for `poll-minutes`, the new ending for both triggers, a repository's own `own-server` over a preset's `github-action` and `poll-minutes`, and `sam/shop` under acme's preset, which gets no line (lines 26 and 27).
- [ ] 4.2 `watchOf`, in `tests/status.test.ts` and `tests/columns.test.ts` (line 28).
- [ ] 4.3 `doctor` and `remove`, in `tests/doctor.test.ts` and `tests/runner-setup.test.ts` (line 29).
- [ ] 4.4 `lunamill init` under such a preset, with and without a trigger in it, in `tests/init.test.ts`: a test first, and a change only where it fails (line 30).
- [ ] 4.5 `scheduleFault`, in `tests/preset-commands.test.ts` (line 25).

## 5. `lunamill init --org`

- [ ] 5.1 The question, the preset, and the workflow file. Tests in `tests/init-org.test.ts` and `tests/workflow-files.test.ts`: both answers, a public `lunamill-config`, and a preset that is already there (lines 31, 32, and 34).
- [ ] 5.2 The step under "Left to do", printed through `into` in `tests/printed.ts` (line 33).

## 6. Docs and specs

- [ ] 6.1 Write the pages lines 36 to 38 name, with the `docs-writing` skill. Search `README.md` and `docs/` for `LUNAMILL_REPOSITORY`, `own-server or manual`, `hosting-the-poller-own-server`, and "serves one repository", and change each. The docs tests in the gate check the links, the headings, and the word count.
- [ ] 6.2 Have `docs-reader` read the changed pages, fix what it finds, and say in the pull request what the read found.
- [ ] 6.3 `lunamill specs new 212`, the Spec lines, and `lunamill specs finish 212`. `lunamill specs check` passes.

## 7. Verify

- [ ] 7.1 Map every Spec line, 1 to 38, to the test that exercises it, and write any that has none. Lines 36 to 38 map to the docs tests and the reader's read.
- [ ] 7.2 Put each transcript of "Proposed docs" beside what the command prints, under "Mockup and result" in the pull request.
- [ ] 7.3 Trace the change with the `lunamill-trace` skill before the pull request is marked ready, since it alters which poller starts a build.
- [ ] 7.4 `npm run format`, then `lunamill gate`. There is no end-to-end suite here.
