# Proposal

From [lunamill-ai/lunamill#77](https://github.com/lunamill-ai/lunamill/issues/77), whose "Proposed docs" holds the approved draft.

## Why

In an organization, a cloud build acts as the organization's GitHub App (#74). Its commits name Claude as their author and the App's bot as their committer, and GitHub shows no "Verified" on them. GitHub marks a commit by an App as verified only when the commit is made through its API with no author, committer, or signature of its own, and an App cannot hold a signing key. A build makes its commits with git, so none qualifies.

The squash merge on the default branch is signed by GitHub either way. What is lost is the badge on each commit of the pull request, and an organization whose rules require signed commits on every branch cannot use cloud builds at all: GitHub's docs say "unsigned commits on the head branch can block a squash merge, even though GitHub would sign the final squash commit."

The owner asked on 2026-11-23, while refining #74, for this to be ready for later: "Unsigned now, ticket for later." For a personal account nothing changes: its builds' commits are unsigned, as today.

### Done when

- In an organization's repository, every commit of a cloud build's pull request shows as "Verified".
- A repository whose rules require signed commits on every branch can be built in the cloud.
- "Signed commits from cloud builds" is offered again in an organization's repository, or is on with nothing to choose, and the docs say which.

### Build order

- This ticket waits on #74, which makes a build act as the App: building this first would have nothing to sign as.

## What Changes

Publish makes a cloud session's commits again as the organization's App, so GitHub signs them. `publish`, `run-credential`, and `docs` change.

## Decisions

- **How are the commits made?** Publish, the job with no AI, makes each of the session's commits again as the App through GitHub's REST API, before the branch moves. GitHub documents this for apps, and Lunamill's updates already do it (#201). `createCommitOnBranch` is not used, since it can't make a merge.
- **When?** Once, in Publish, after its checks and before the branch moves. The session, its skills, and the commit guard don't change.
- **Is Claude still named?** Yes, with `Co-authored-by: Claude <noreply@anthropic.com>` on each commit a session in the cloud made under the App. Chosen by the owner on 2026-12-23. The name comes from the one place that already holds it, so another coding agent would name itself there.
- **What does a session on a machine see?** Only the new commits. The session's own IDs never reach the branch, so nothing on a machine has to be reset, and Publish puts the new ID in place of an old one in what it posts.
- **A setting?** No. It is on in an organization with nothing to choose, and the docs say so.
- **Personal accounts?** Left out. GitHub signs what an app makes, and not what a person's token makes, so it would need a signing key stored for builds.
- **When GitHub doesn't take the commits,** a passing failure is tried again, and otherwise nothing is pushed. Publish never falls back to unsigned commits.
- **The rule that blocks a build is wider than the text above says.** Requiring signed commits on the default branch alone is enough. On 2026-12-23 the nine commits of #222, a cloud build, were signed again and force-pushed from the owner's account.
- **Tried on GitHub on 2026-12-23,** in `lunamill-ai/scratch-77`, archived, with the App's token holding only what Publish's holds for code and pull requests. Four commits, one of them a merge of the default branch that brought in a changed workflow file, all showed as Verified, and the pull request was clear to merge with signed commits required on every branch. The same commits pushed with git were blocked. The files were sent to a ref under `refs/lunamill/` first, as the design does, with that rule on, and the ref was removed after. A second push, sent the same way, moved the branch forward, was signed, and started CI. GitHub refused a move that was not forward.
- **Build order:** nothing. #74 is closed, and no open ticket waits on this one. #222 changes `src/session-publish.mts` too, which is a merge conflict at most.
