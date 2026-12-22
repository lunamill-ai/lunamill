# Tasks

## 1. The commit on GitHub

- [ ] 1.1 Add the code host's method that makes a commit on a branch, in `src/code-host/types.mts` and `src/code-host/github.mts`, and in `tests/memory-code-host.ts`. In `tests/code-host-github.test.ts`, stubbing the transport, check the calls and bodies in order: blobs as base64, a tree with a `100755` entry and a `sha: null` deletion, a commit body with no `author` and no `committer`, and the ref made. Red first.
- [ ] 1.2 In the same file, check a 422 on the ref's `POST` is followed by the `PATCH` with `force: true`, and that any other error is thrown as it came.
- [ ] 1.3 Add the method's row to the code host table in `docs/developing.md`.

## 2. The update

- [ ] 2.1 In `src/update.mts`, make `open()` commit on GitHub when it acts as the App, and wire `LUNAMILL_APP_SLUG` in `run()`. In `tests/update.test.ts`, with the file's fake deps, check under the App that no `git push` is called, the method gets the parent, the title, and the entries for a rewritten, a new, a deleted, a moved, an executable, and a binary file, whose bytes include some that are not UTF-8 and arrive unchanged, and the pull request is opened (lines 1, 2, 8). Check without the variable, and with it empty, that `git push -u` is called and the method is not (line 9).
- [ ] 2.2 Check the tree comparison: a returned tree that differs opens no pull request, makes no branch, and prints line 3's reason. Mutate the comparison away and watch it go red.
- [ ] 2.3 Check a refused call prints line 5 for each transport's wording and for an error with no status, opens no pull request, calls no `git push`, exits 1, and that an update before it stays and one after it is opened (lines 5, 6). Check a second run then opens it (line 7).
- [ ] 2.4 Check `updatePoller` under the App takes the same path (line 11).

## 3. The two jobs

- [ ] 3.1 Rename `APP_SLUG` to `LUNAMILL_APP_SLUG` in both steps and fix the comment. In `tests/workflows.test.ts`, reading the YAML, check each step's `env.LUNAMILL_APP_SLUG` is `${{ steps.app.outputs.app-slug }}` and its script no longer names `APP_SLUG` alone; run the step's script in the file's sandbox with and without the variable and check the git identity each sets (lines 10, 11).

## 4. Specs and docs

- [ ] 4.1 `lunamill specs new 201`, write lines 1 to 13 and the "No longer" into `updates`, `org-poller`, and `docs`, and `lunamill specs finish 201`. `lunamill specs check` passes.
- [ ] 4.2 Change the three docs pages as `## Proposed docs` gives them, with the `docs-writing` skill loaded. Search `README.md` and `docs/` for "can't sign" and "nothing is signed" and fix each that is about an update (lines 12, 13). The docs tests in the gate pass.
- [ ] 4.3 Run `docs-reader` on the changed pages, as "Small changes: this repository" says for a change that is not small, and fix what it finds.

## 5. Verify

- [ ] 5.1 Map each Spec line, 1 to 13, to the test that exercises it, and write any that has none.
- [ ] 5.2 Put the "Mockup and result" comparison for line 5's transcript in the pull request.
- [ ] 5.3 `npm run format`, then `lunamill gate`. There is no end-to-end suite here.
