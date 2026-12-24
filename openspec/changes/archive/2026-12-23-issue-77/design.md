# Design

## Where it goes

- `src/handoff/remake.mts`, new: makes the commits again. It is given the bare clone, the session's newest commit, the base, the default branch, the code host, a way to push and delete a ref, and `sleep`, and returns the new newest commit and a map from each old ID to its new one. It imports nothing of the App's sign-in.
- `src/session-publish.mts`, `pushed()`: after `checked()` passes, under the App it calls the above and then moves the branch. Otherwise it calls `d.push` as today. It returns the new tip and the map, so `publish()` hands the new tip to `settle()` and puts the new IDs into `asked` before the loop that carries the requests out.
- `src/session-jobs.mts`, `publishDeps()`: whether it is under the App is `LUNAMILL_APP_CLIENT_ID` and `LUNAMILL_APP_PRIVATE_KEY` both set and not empty, the same test the job's "Sign in" step makes. Publish's step already gets both, so `session.yml` does not change.
- `src/code-host/types.mts` and `src/code-host/github.mts`: two new methods, below. `makeCommit`, which updates use, stays: it uploads each file, takes one parent, and moves its branch by force.
- `tests/memory-code-host.ts` gets both methods, and `docs/developing.md` a row for each in the `CodeHost` table. In "What is built" there, the row "Verified commits from a build that acts as an organization's App" becomes Working.
- `src/handoff/index.mts`: `AUTHOR` is where the co-author line's name and address come from.
- Specs `publish`, `run-credential`, and `docs`, through `lunamill specs new 77` and `lunamill specs finish 77`. Docs: load the `docs-writing` skill first.

## Contracts

In this order, once the bundle has passed every check:

1. `git push REMOTE TIP:refs/lunamill/TIP` from the clone, with `core.hooksPath=/dev/null` as `push` has. TIP is the session's newest commit. This gives GitHub the files without making a branch, so a rule on branches does not see unsigned commits, and no upload is needed for each file.
2. `git rev-list --reverse --topo-order TIP --not BASE refs/heads/DEFAULT`: the commits to make, parents first. It is the list `checkBundle` counts.
3. For each, `POST repos/OWNER/NAME/git/commits` with `{ message, tree, parents }` and nothing else, sent with the transport's `body` option. `tree` is `git rev-parse COMMIT^{tree}`. `parents` are the commit's own, in order, each replaced by its new ID where the map has one. An `author`, `committer`, or `signature` field makes GitHub leave the commit unsigned. The new method, such as `commitTree({ message, tree, parents })`, returns the ID.
4. The branch: the other new method, such as `advance(branch, commit)`. `POST git/refs` with `{ ref: "refs/heads/BRANCH", sha }`, and on a 422 that says `Reference already exists`, `PATCH git/refs/heads/BRANCH` with `{ sha, force: false }`. `makeCommit` already tells that 422 from a rule's.
5. `git push REMOTE :refs/lunamill/TIP`, in a `finally`.

- **The message:** `git log -1 --format=%B COMMIT`, with the old IDs in it replaced, then through `git interpret-trailers --no-divider --if-exists addIfDifferent --trailer "Co-authored-by: NAME <EMAIL>"` on standard input. That joins a block of trailers already there, and does not repeat a line that differs only in the key's case.
- **Replacing an ID:** each match of `/\b[0-9a-f]{7,40}\b/g` that is the start of exactly one old ID becomes the new ID's first characters, as many as were written.
- **Which text of a request:** the values of its `files`, and each word of `argv` that is not one of the `files`' names. Those names are paths a session chose and may hold such characters, and `argv` finds its file by them.
- **REASON:** `answerOf` in `src/tickets/transport.mts`. For a `git push` that failed, it gives the error's last line.

## States

Checks passed → files sent to `refs/lunamill/TIP` → each commit made → branch made or moved → the ref removed → the requests carried out → CI waited for. A failure before "branch made or moved" leaves nothing a branch reaches, and goes to `refuse()` as a refused push does.

## Edge cases

- **Tried again:** a call is tried again when `statusOf(error)` is null or 500 and up. A failed `git push` of step 1 has no status, so it is tried again whatever the reason. Use `d.sleep` with `POLL_MS`, as `signedIn` does.
- **A branch call whose answer was lost** is tried again and finds the branch there: the `PATCH` to the same commit is a forward move, and succeeds.
- **Making a commit twice** after a lost answer leaves one nothing reaches, which is harmless.
- **A person pushed while the session ran:** `faultBefore` refuses most of these as today, and `force: false` refuses one that lands after it.
- **A merge of the default branch that brings in a workflow change** goes through without the App's permission to change workflows. This was tried.
- **More than 80 commits in a run** can meet GitHub's limit on writes in a minute. That is a refusal with GitHub's reason, and is accepted: no build comes near it.
- **A review run** commits nothing and does not reach this.

## Risks and rollback

If making commits starts to fail, every cloud build in an organization ends "Not pushed", with its commits kept in the run for seven days. The first thing to change is the condition in `publishDeps()`: with it false, Publish pushes with git, unsigned, as before.

## Dependencies

- No owner-only step, and no ticket to wait for.
- It can be built in the cloud: no file under `.github/workflows/` changes.
- It changes how a commit reaches the branch, not what triggers a step, who runs, or when, so "Changing the process" asks for no trace. If the build changes a job's condition, token, or permissions, that no longer holds.
- `docs-reader` is not needed: its description leaves out a few lines of copy. Say so in the pull request.
