# Proposal

From [lunamill-ai/lunamill#181](https://github.com/lunamill-ai/lunamill/issues/181), whose "Proposed docs" holds the approved draft. Its `pull-request-waits` lines are built in lunamill-ai/lunamill.ai, which keeps no specs.

## Why

lunamill.ai's waits view (lunamill-ai/lunamill.ai#47) shows how long a
ticket waited on its owner between its spec and its merge: how long a
draft waited for the owner to mark it ready, and how long a ready pull
request waited for the owner to merge it. Nothing Lunamill sends today
lets the app work either out.

This was part of #175. On 2026-12-02 the owner moved it here, because
both questions #175's first build had to ask, and the one spec line that
build reworded, were in the waits. #175 now sends only what GitHub
records: each pull request's states, each CI run, and each card's move
to Ready.

## What changes

The read of a pull request also sends the CI runs on each commit a force push replaced. lunamill.ai works each wait out from what it then holds.

## Not part of this

- No page, chart, or wording for a wait in the app: lunamill-ai/lunamill.ai#47 draws them, and says what each is called.
- No new event type, and no push, review, check run, or commit status sent.
- No record that a build left a draft for its owner: no `lunamill pr leave-draft`, and Publish marks nothing.
- No fact that a pull request merges itself.
- Nothing for the minute a cloud run takes to start, for a session that waits on something else, or for CI failed with nothing running: "What is counted wrong" in "Proposed docs" lists them.
- No run sent that a push started before its pull request opened, on a commit a force push later replaced.
- No history sent by itself for pull requests rebased more than 14 days before Lunamill's release: the owner runs `lunamill telemetry report --days 90` once, if they want them.
- No change to the line `lunamill telemetry report` prints, to any docs page, or to when any job runs.

## Decisions

- **Track: `spec`.** The change is not small: lunamill.ai gains the code that works out every pull request's waits, and what Lunamill sends for a rebased pull request changes, which the `telemetry-ci` spec describes.
- **`dx-first` was run, and the owner approved its draft as written (2026-12-24),** all five of its choices included: "Proposed docs" above. The five are its "What was chosen, and what was turned down".
- **The app works the waits out, and Lunamill sends nothing new (owner).** No `pr.wait`, no push, no status or check, no mark on a draft, and no fact that a pull request merges itself. Of "What is known" above, the second, third, and fourth points are replaced by choices 3, 1, and 2, and the fifth is settled by choice 4.
- **The fixture is #222 as GitHub and its cloud runs recorded it, which is not quite the pull request the draft described.** The draft said the fixture would also be "a draft with CI passed while its agent worked". No pull request on record was that and was rebased too: #222 is the only one of the 60 with a force push, and as a draft it had CI passed for six seconds, with no agent working. So #222 is the fixture, with nothing made up in it, and a draft whose agent is still working is a test of its own, with made-up times (Spec line 10).
- **A run counts for a pull request by its branch first, then by its commit.** A CI run on the pull request's own branch, started while it was open, is that pull request's, whether or not a force push has since replaced its commit. Any other run is matched by its commit, as today (A14).
- **A run that a push started before the pull request opened, on a commit a force push later replaced, is still not sent.** Nothing ties it to the pull request: its commit is gone from the list, and a branch's name can be used again by a later pull request, so the branch alone is not enough before the pull request opened. It only arises where CI runs on a push to a branch, and costs the wait before the next push.
- **The waits are worked out when they are read, and no table of waits is kept.** They come from four kinds of rows the app already stores, so a rule that changes needs no rebuild (L5), and working time that arrives late corrects a wait by itself.
- **Found while refining: an open pull request can also show as waiting while CI runs on it.** A CI run is sent once it has finished, so the app does not know one is going until then. The wait corrects itself when the run arrives, as it does for an agent's time. lunamill-ai/lunamill.ai#47's list of what waits now meets both.
- **How the owner will know it works.** Nothing shows in the app until lunamill-ai/lunamill.ai#47 draws the waits. Until then the proof is the shared test: #222's record gives 6 seconds waiting to be marked ready and 1h 50m waiting for a merge. After Lunamill's release, a rebased pull request's CI runs on its replaced commits show on its ticket's timeline, which already draws every CI run.
- **No docs page and no command's output changes.** `packages/telemetry/MODEL.md` is updated as "Proposed docs" lists.
- **No merge order is recorded, and none is needed.** The app already takes every event the fixed read sends, and the waits read only what is stored, so each pull request works without the other. Merged before Lunamill's fix is released, lunamill.ai's code gives a rebased pull request a shorter wait, as it would today. The cloud builds lunamill-ai/lunamill first, and lunamill-ai/lunamill.ai's build copies the fixture from that pull request's branch. If review changes the fixture in lunamill-ai/lunamill after that, lunamill-ai/lunamill.ai's copy is synced again before it merges.
- **The release (owner's steps):** none beyond the usual. lunamill.ai deploys when its pull request merges, and the owner releases Lunamill when they choose. Neither has to come first (choice 5).
- **Built from the board.** Neither repository's part changes a file under `.github/workflows/`, and no step of the build needs a sign-in: GitHub's recorded answers for the fixture are in the builder's notes.
- **Build order:** nothing open blocks this. #175, which "Waits on" names, is closed. lunamill-ai/lunamill.ai#47 waits on this ticket, and the relationship is already recorded there: it draws the waits this ticket works out, and adds no rule of its own for when a pull request waits. lunamill-ai/lunamill.ai#55 adds a migration to lunamill-ai/lunamill.ai too. Neither needs the other, and whichever is built second takes the next free number.
