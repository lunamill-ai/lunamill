# Proposal

From [lunamill-ai/lunamill#201](https://github.com/lunamill-ai/lunamill/issues/201), whose "Proposed docs" holds the approved transcripts and docs.

## Why

An update pull request that an organization's App opens can't merge in a repository whose default branch requires signed commits. The update job's commit is unsigned, so GitHub blocks the merge even when every check passes. Someone then has to re-sign the commit by hand and force-push the update branch, which starts every check again.

### What happened

The 0.2.0 update in lunamill-ai/lunamill.ai (pull request 59) was opened by the update job, as `lunamill-lunamill-ai[bot]`. Every check passed, and the pull request showed as blocked. Its one commit was `unsigned`, and lunamill.ai's ruleset for `main` has `required_signatures`. The owner re-signed it locally with `git commit --amend --no-edit -S --reset-author` and force-pushed. Every check then ran again, and `e2e` hung installing Playwright on that re-run.

The previous update there, 0.1.32 (pull request 54), was made by hand on the owner's machine, so it was signed and never hit this.

### Why it happens

- The update job (`.github/workflows/run-default-branch.yml`, around line 369) signs only with an SSH key from `LUNAMILL_SIGNING_KEY`, set with `git config gpg.format ssh`.
- `src/parts.mts:72` turns the signing part on only when the App's key is not set: `if (has([SIGNING_KEY]) && !has([APP_KEY])) on.add("signing")`.
- `docs/integrations/github.md`, "Signed commits on Lunamill's updates", says "An organization's App can't sign, so skip this there." It doesn't say that a repository requiring signed commits then blocks every update the App opens.

### What a fix could be

GitHub signs commits a GitHub App makes through its API, such as GraphQL's `createCommitOnBranch` or the REST git database endpoints, and shows them as Verified with no key to hold. If the update job made its commit that way as the App, instead of committing with git and pushing, the commit would be Verified. That would hold for an organization with no `LUNAMILL_SIGNING_KEY` at all.

This rested on a GitHub fact nobody had tried here: whether a commit an installation token makes shows as Verified and passes a `required_signatures` rule. Refinement tried it, and it does ("Tried on GitHub", below).

#77 asks the same of a cloud build's commits, by the same means, and its open questions apply here too: `createCommitOnBranch` names the credential's owner as author. Neither waits on the other. Whichever is built first makes the commit through GitHub's API, and the other reuses it.

The questions this section asked are settled, under Decisions: only the update's commits, made by GitHub's REST API, and the personal key stays.

### Done when

- An update pull request the App opens in a repository with `required_signatures` shows its commit as Verified, and can merge once its checks pass, with nobody re-signing it.
- `docs/integrations/github.md` says how an organization's update commits are signed, in place of "An organization's App can't sign".

## What Changes

The commits of the pull requests `lunamill update` opens as an organization's App are made on GitHub, which signs them.

## Decisions

- **Which commits are signed here:** the update's only. A cloud build's commits and the conflict fix's stay unsigned and stay #77's (the owner, 2026-12-21).
- **The key on a personal account:** `LUNAMILL_SIGNING_KEY` and "Signed commits on Lunamill's updates" in `lunamill init` stay as they are (the owner, 2026-12-21).
- **How the commit is made:** by GitHub's REST endpoints for blobs, trees, commits, and refs, with no author and no committer given. Both REST and GraphQL passed the check under "Tried on GitHub"; REST also keeps a file's executable bit.
- **How the update knows it acts as the App:** the job's step sets `LUNAMILL_APP_SLUG` to the App's slug, the variable a cloud session already reads for the same thing. Set and not empty, the commit is made on GitHub. Otherwise it is made with git and pushed, as today, which is also what `lunamill update --pull-requests` does on a person's machine.
- **Deleted and moved files:** a deleted file is removed in the commit, and a moved file is a removal and an addition. The update checks that the commit GitHub made holds exactly the files written here, and refuses to open the pull request if not.
- **Binary files:** every changed file is sent as its bytes, so none is altered.
- **An update's branch that already exists:** it can only be what a failed run left, since an update whose branch ever had a pull request is not opened again. The branch is moved to the new commit, replacing what was there.
- **One update fails, others in the same run:** the rest still go on, and the run exits 1, as it does today when a preset's update is refused.
- **Build order:** none. Neither #201 nor #77 waits on the other; whichever is built second reuses the first's code for making a commit on GitHub.
- **Where it is built:** on a person's machine, since it changes two files under `.github/workflows/`. Tell a session to build it; do not move the card to Ready.
- **No Threats section:** no new credential and no new permission. The App's token for these jobs already holds write access to contents, workflows, and pull requests, and `LUNAMILL_SIGNING_KEY` is unchanged.
