# Tasks

## 1. A preset's value that no longer fits

- [ ] 1.1 In `tests/preset.test.ts`, "combining presets", write each row of the ticket's first table and watch it fail with the message the table gives, then add the table of what goes with what. Covers lines 1 to 3 and 6.
- [ ] 1.2 The same for `site: none` and `commands.end-to-end: none` with a preset that lists the reviewers, and for a preset for some folders with a site. Covers lines 4 and 5.
- [ ] 1.3 In `tests/preset.test.ts`, two presets where the later contradicts the earlier, where the earlier contradicts the later, which is refused, and where `.lunamill/choices.yaml` chose the earlier.

## 2. Turning a setting off

- [ ] 2.1 In `tests/config.test.ts`, `none` for each key of lines 7, 8, and 16 to 19, with no preset. Covers lines 16 to 20.
- [ ] 2.2 In `tests/preset.test.ts`, `none` and `[]` over a preset for each. Covers lines 7 and 8.
- [ ] 2.3 Refusals: the two lists, a blank key, and `none` in a preset. Covers lines 9 to 11.
- [ ] 2.4 `settings.schema.json` accepts `none` where the code does, checked in `tests/settings-schema.test.ts`.

## 3. What the organization's poller reads

- [ ] 3.1 In `tests/preset-sync.test.ts`, "a repository whose preset's repository runs the organization's poller", each of the five keys refused with its line, two at once, the same value accepted, and `own-server` and `manual` accepted. Check that nothing was written. Covers lines 12 to 14.
- [ ] 3.2 In `tests/preset-fetch.test.ts`, `pinAt` records `poller-reads` for a preset in a folder, and in `tests/preset-sync.test.ts` a repository that follows only that preset is refused. A lock without `poller-reads` is accepted. Covers line 15.

## 4. Explain and the pollers

- [ ] 4.1 In `tests/preset.test.ts`, "lunamill config explain with presets", the marks of lines 21 to 23, and that the lock `sync` writes parses back to the same settings.
- [ ] 4.2 In `tests/poller.test.ts`, "a repository whose own settings file sets no builds.trigger", line 24, and in "the poller you host", line 25, each from a lock `sync` wrote. Both are red today at the sync step, not in the poller.

## 5. Docs

- [ ] 5.1 In `docs/concepts/presets.md`, put the section under "Proposed docs" in place of its paragraph and example on `off: true`, and make the other changes listed there.
- [ ] 5.2 Cut as many words as this adds. The docs hold about 39,990 words of prose against the 40,000 a test in `tests/docs-style.test.ts` allows, and the new page alone adds about 250. Cut first what another page repeats, starting with the pages this touches: `docs/reference/config/builds.md` repeats `docs/cloud/builds-from-the-board.md` on what a schedule costs. Do not raise the limit.

## 6. Verify

- [ ] 6.1 Map every Spec line to the test that exercises it in the pull request, and write any that is missing.
- [ ] 6.2 Run the `lunamill-trace` skill, since `sync.mts`, `poller.mts`, and `workflow-files.mts` are read by what this changes ("Changing the process: this repository" in `CLAUDE.md`).
- [ ] 6.3 Run `lunamill gate`.
