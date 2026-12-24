# Tasks

## 1. The code host

- [ ] 1.1 Add the two methods to `src/code-host/types.mts`, `src/code-host/github.mts`, and `tests/memory-code-host.ts`. Verify in `tests/code-host-github.test.ts`: the commit's request holds only `message`, `tree`, and `parents`, with two parents for a merge; the branch is made when new, moved with `force: false` when there, and a rule's 422 keeps its own reason (lines 1, 4, and 8).

## 2. Making the commits again

- [ ] 2.1 Write `src/handoff/remake.mts`. Verify in a new `tests/handoff-remake.test.ts` on real git, the code host's calls answered by a bare repository with `git commit-tree`: files, order, and parents of three commits with a merge of the default branch among them; a commit already on the pull request keeps its ID (lines 1 and 3).
- [ ] 2.2 The message. Verify there: the line is added after a body and to a block of trailers, is not repeated when the session wrote it, and an earlier commit's ID in it is replaced (lines 2 and 6).
- [ ] 2.3 Trying again, and removing the ref. Verify there with a `sleep` that returns at once and a count of calls: a 502 and an error with no status get three more tries, a 422 none, and the ref is gone after a success and after a failure. Run it the first time with `NODE_OPTIONS=--max-old-space-size=512`, since a wait that never ends fills memory (lines 7, 8, and 10).

## 3. Publish

- [ ] 3.1 Wire it into `pushed()`, `publish()`, and `publishDeps()`. Verify in `tests/session-publish.test.ts`: under the App the branch holds the new commit and CI is waited for on it, and the pull request is marked ready; a refusal pushes nothing, does not call `push`, and posts the "Not pushed" comment; a refused check sends nothing and names the session's ID; without the App the session's own commit is pushed (lines 4, 5, 8, 9, and 11).
- [ ] 3.2 Put the new IDs into the requests. Verify there: a title, a body, a comment, a reply, and a follow-up that name a commit, one by 7 characters and one by its whole ID; an ID that is not the session's stays; and a request whose file's name holds a commit's ID is still carried out (line 6).
- [ ] 3.3 Verify in `tests/session-jobs.test.ts` that both the key and the client ID are needed for the App's way, and that either one alone, or empty, is not enough (line 11).

## 4. Docs and specs

- [ ] 4.1 Change the six pages as "The docs that change" gives them, and `docs/developing.md` as "Where it goes" says. Verify with `npx vitest run tests/docs*.test.ts`, which hold the word limit, the links, and the ban on a product's name outside its page, and by searching `docs/` for "unsigned" and "signed" (line 13).
- [ ] 4.2 Fold the Spec in with `lunamill specs finish 77`, and run `lunamill specs check` (line 12 is checked by the tests of lines 1, 2, and 11).

## 5. Finish

- [ ] 5.1 Map every Spec line to the test that exercises it, in the pull request, and write a test for any line without one.
- [ ] 5.2 Prove each new test can fail: its red run, or one mutation.
- [ ] 5.3 Run `npm run format` and `lunamill gate`.
