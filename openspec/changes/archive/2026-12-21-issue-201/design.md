# Design

## Where it goes

- `src/update.mts`, `open()`: the one place all three updates are committed (`asPullRequests` for Lunamill's and each preset's, `updatePoller` for the poller's file). Keep `git add -A` and `git commit -m TITLE` as a local commit that is never pushed: it gives the tree to compare against and leaves the checkout clean for `git switch --detach`. Under the App, replace `git push -u` with the commit on GitHub. Without it, `git push -u` stays.
- `UpdateDeps` and `PollerDeps` (through `Opening`) gain what `open()` needs: whether it acts as the App, the code host's new method, and a git call that returns a Buffer, since `git` returns UTF-8 text and would alter a binary file. `run()` wires the first from `process.env.LUNAMILL_APP_SLUG`, as `branchName` in `src/ticket.mts` reads it.
- `src/code-host/types.mts` and `src/code-host/github.mts`: one new method on the code host that makes a commit on a branch from a parent commit, a base tree, a message, and a list of entries, and returns the new tree's and commit's IDs. Name it for what it does, not for updates: #77 reuses it. Add its row to the code host table in `docs/developing.md`, and to `tests/memory-code-host.ts`.
- `.github/workflows/run-default-branch.yml`, job `updates`, step "Open the pull requests", and `.github/workflows/poller.yml`, job `updates`, step "Open the pull request": rename the step's `APP_SLUG` to `LUNAMILL_APP_SLUG`, in `env` and in the script. Rewrite the comment above the first, which says nothing is signed under the App. Rewrite the comments above both jobs' checkouts that say the push is the App's, which it no longer is under the App. Leave both checkouts and the git name and email as they are: the local commit still needs an identity. These two files are not copies; edit them where they are.
- `openspec/specs/updates/spec.md`, `org-poller`, and `docs`, through `lunamill specs new 201` and `lunamill specs finish 201`.
- Docs: `docs/integrations/github.md`, `docs/maintain/updating.md`, `docs/integrations/github-organizations.md`, as `## Proposed docs` gives them. Load the `docs-writing` skill first.

## Contracts

- `LUNAMILL_APP_SLUG`: the App's slug, set by the step from `steps.app.outputs.app-slug`. Empty under the build token.
- The calls, in order, each against `repos/OWNER/NAME`, sent with the transport's `body` option:
  1. For each added or rewritten path, `POST git/blobs` with `{ content: BASE64, encoding: "base64" }`. Read the bytes as a Buffer, with `git cat-file blob ID`, so a binary file and a symlink's target go through the same way. The ID GitHub returns equals the local blob's.
  2. `POST git/trees` with `{ base_tree: TREE_OF_PARENT, tree: [...] }`: `{ path, mode, type: "blob", sha }` for each added or rewritten path, with the mode git recorded (`100644`, `100755`, or `120000`), and `{ path, mode: "100644", type: "blob", sha: null }` for each deleted path.
  3. Compare the returned tree's ID with `git rev-parse HEAD^{tree}` of the local commit. Unequal is line 3.
  4. `POST git/commits` with `{ message: TITLE, tree, parents: [PARENT] }` and nothing else. An `author` or `committer` field makes GitHub leave it unsigned.
  5. `POST git/refs` with `{ ref: "refs/heads/BRANCH", sha }`. On 422, where the ref exists, `PATCH git/refs/heads/BRANCH` with `{ sha, force: true }`.
- PARENT is `git rev-parse REMOTE/BRANCH` after the fetch `asPullRequests` already does. The paths come from `git diff-tree -r --no-renames --raw -z PARENT HEAD`, which gives each path's status, mode, and blob ID, and reads a move as a removal and an addition.
- The calls are made one after another, not at once: GitHub limits bursts of writes.

## States

One update, under the App: local commit made → blobs sent → tree made and compared → commit made → branch made or moved → pull request opened. A failure before "branch made or moved" leaves nothing on GitHub that a branch reaches. Every exit, success or failure, ends with `git switch --detach REMOTE/BRANCH`, so the next update starts from the default branch.

## Edge cases

- **A leftover branch** from a run that failed between the branch and the pull request: line 4.
- **Both transports.** `src/tickets/transport.mts` has two, and each words an error its own way. STATUS comes from `statusOf`, and TEXT from `HttpError.reason`, or from the GitHub CLI's line, `gh: TEXT (HTTP STATUS)`. When neither has a text, as in a CLI line of `gh: HTTP 502`, TEXT is `STATUS_CODES[status]` from `node:http`. Test all three.
- **An error with no HTTP status,** such as a network failure: REASON is the error's last line.
- **Any other error** in `open()` that is not from these calls, such as `git commit` with nothing to commit, behaves as it does today.
- **A session in the cloud** has `LUNAMILL_APP_SLUG` set and runs no update. Nothing reads the variable in `update.mts` but `--pull-requests`.

## Risks and rollback

If commits on GitHub start failing, no update opens in an organization: each run's log has the line in 5, and `lunamill doctor` says a newer release is out. The first thing to change is the `LUNAMILL_APP_SLUG` line of the two steps: without it the update pushes with git, unsigned, as before.

## Dependencies

- No owner-only step, and no ticket this one waits on or that waits on it.
- Built on a person's machine: a session in the cloud cannot commit a workflow file.
- The change alters how a commit is made, not what triggers a step, who runs, or when, so "Changing the process" asks for no trace. If the build changes a job's `if`, token, or permissions, that no longer holds.

## Changed while building

- **The tree is compared inside the code host's method,** which is given the tree the commit should have and rejects with `FilesDifferError`, since nothing may be made on GitHub after the comparison fails. It returns the commit's ID alone.
- **Only a 422 that says `Reference already exists` moves the branch.** GitHub answers 422 for a rule that refuses a new branch too, and moving a branch that is not there would hide that reason.
- **The updates' tests run on real git,** in `tests/update-as-app.test.ts`, with GitHub's calls answered by the checkout's own remote.
