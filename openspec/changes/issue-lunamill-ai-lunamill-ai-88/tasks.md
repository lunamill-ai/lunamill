# Tasks

## 4. The docs (lunamill-ai/lunamill)

- [ ] 4.1 Load `docs-writing`, then add the section and replace the four sentences from "Proposed docs" (lines 39 to 41). Verify with a search of `docs/` and `README.md` for "have it deleted" that finds nothing. In `tests/docs.test.ts`, one test: no page under `docs/usage/` says usage can't be deleted, `dashboard.md` has the section, and the other pages of lines 40 and 41 link to it.
- [ ] 4.2 Change L5 in `packages/telemetry/MODEL.md` (line 42).
- [ ] 4.3 Run `docs-reader` on the changed pages, and say in the pull request what it found.

## 5. Verify

- [ ] 5.1 Map every Spec line to the test that exercises it, in the pull request of the repository it belongs to, and write the test for any line without one. Line 42 needs none. Lines 18 to 21 and 29 are also in the "Mockup and result" comparison.

## 6. Last

- [ ] 6.2 `lunamill gate` in each repository.
