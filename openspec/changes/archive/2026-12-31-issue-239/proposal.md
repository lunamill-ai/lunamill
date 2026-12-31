# Proposal

From [lunamill-ai/lunamill#239](https://github.com/lunamill-ai/lunamill/issues/239), whose "Proposed docs" holds the approved transcripts. "Line N" below is the numbered Spec line of the ticket. "The mark" is `<!-- factory: owner-marks-ready -->`.

## Why

When a session on a person's machine leaves its pull request a draft for the owner to mark ready, neither the board nor `lunamill status` says that it waits on them. The ticket's card is In review, and its Session is still the local session that built it, so it looks like that session has it.

#233 fixes this for a build in the cloud: a ticket whose open pull request is a draft with `<!-- factory: owner-marks-ready -->` in its body shows "Waiting on you". It reads the mark alone, and never asks where the pull request was built. But only Publish writes that mark, for a cloud session that ran `lunamill pr open --draft`. Nothing a local session runs records that it left its draft to the owner:

- `lunamill pr open` on a person's machine opens a draft unless it is given `--ready`. It takes `--draft` and does nothing with it (`case "open"` in `src/pr.mts` reads `--ready` only), and it writes no mark.
- The build skill has a local session leave a draft by skipping `lunamill pr ready` (step 6 of `skills/lunamill-build/SKILL.md`, "Two cases change the body"). Skipping a step leaves nothing to read.
- "Branching, pushing, and review" in `rules.md` names when a pull request stays a draft for the owner: a small change whose build made a layout or style choice, one the owner said they want to see first, and a skill that runs as parallel slices. "A session in the cloud" then says a cloud session opens such a one with `lunamill pr open --draft` "in place of skipping that step". There is no such line for a local session.

So a local session's draft looks the same as one a session is still working on. Once that session is closed, or stops watching, nothing says the draft is the owner's, and the automated review and the conflict sweep both skip drafts.

Today such a ticket prints like this, once its session no longer watches it:

```text
In review  1
  #127  Turn the pull request review on with true            2h              $1.20  local 749cadda
        ↳ Pull request #131 · draft · checks passing · no open threads
```

It should print as a cloud build's does after #233:

```text
In review  1
  #127  Turn the pull request review on with true            2h              $1.20  Waiting on you
        ↳ Pull request #131 · draft · checks passing · no open threads
```

## What changes

- A local session that leaves its pull request a draft for the owner to mark ready records it with the same mark Publish writes, `<!-- factory: owner-marks-ready -->` in the pull request's body, so #233's reading shows the ticket In review with "Waiting on you" as its Session, on the board and in `lunamill status`, with nothing new to read.
- A draft a local session is still working on, which it will mark ready itself, has no mark and shows its session as it does today.
- Once the owner marks the pull request ready, the card stops saying so, as #233 has it.
- The build skill and the rules say how a local session records it, in the same words for a session in the cloud where the step is the same.
- `docs/workflow/status.md` no longer says only a build in the cloud leaves such a draft, and `docs/reference/cli-internal.md` says what `lunamill pr open --draft` does.

## Not doing

- Changing how a ticket's Session is read. #233's rule stands as it is.
- Showing "Waiting on you" on the row of a pull request that closes no ticket, in `lunamill status` or on the board.
- Making a ready pull request a draft again, from any command.
- Taking the mark out of a description, in `lunamill pr ready` or anywhere else.
- `lunamill pr draft` in a session in the cloud, or any change to what Publish does.
- Waiting for checks to pass before the card says "Waiting on you".
- Marking the drafts that earlier sessions left: `lunamill pr draft N` does one when the owner or a session runs it.
- Changing a workflow file, or when the board sync runs on a pull request's events.

## Decisions

- **While the session that left the draft still watches it, what does the card say?** "Waiting on you" at once (owner, with the draft). The draft is the owner's to mark ready whether or not a session watches it, and the pull request's line says `a session is watching it`. Showing the session until its watch ends would leave the session's name on the board until the nightly sync, since a watch running out starts no sync.
- **When is the mark written?** When the draft opens, by `lunamill pr open --draft`, on a person's machine as in the cloud, and later by a new command, `lunamill pr draft N`, for a pull request that is already open (owner, with the draft). So the card says "Waiting on you" while the first checks still run, as a cloud build's does today, and a session is told the same thing in both places.
- **`lunamill pr draft N` on a pull request already marked ready** refuses and says why (owner, with the draft). Its review has started by then. It does not make the pull request a draft again: the owner can do that on its page.
- **Does a skill that runs as parallel slices count?** Yes (owner, with the draft). It cannot stay to work a review, so nothing moves until the owner marks its draft ready. It opens with `lunamill pr open --draft`. A pull request that closes no ticket keeps its row in `lunamill status` as it is, since that row has no Session.
- **Does anything take the mark away again?** Nothing (owner, with the draft). It counts only while the pull request is a draft, as #233 reads it. `lunamill pr ready N` leaves it, and a pull request made a draft again later says "Waiting on you" again.
- **The trace's draft counts too** (owner, with the draft). Where `.lunamill/change-types.md` is missing, `lunamill-trace` leaves the pull request a draft for the owner to write the file. On a person's machine that draft is recorded like the others. In the cloud it already opens with `--draft`.
- **`--ready` with `--draft` is refused** (owner, with the draft). Today `lunamill pr open` takes both and `--ready` wins without a word.
- **The command's name is `lunamill pr draft N`.** It pairs with `lunamill pr ready N` and with `--draft`, so one word says "left to its owner" wherever a session says it.
- **`lunamill pr draft N` starts the board sync itself.** The sync runs when a pull request opens, closes, is marked ready, or is made a draft, and not when its description changes, so without this the board would wait for the nightly sync. It starts it the way the `lunamill ticket` commands that record something do, in the repository of each ticket the description links. A description that links no ticket starts none, since no card would change.
- **`lunamill pr draft N` checks its mark after writing it.** `lunamill pr watch` rewrites the description every 15 minutes from a copy it read a moment before, and would drop a mark written in between. One check and one more write is the whole of it: it narrows the gap and does not close it, and running the command again is the fix when a mark is lost.
- **A cloud build's own draft can be left to the owner from a machine.** `lunamill pr draft N` on a draft a build in the cloud opened adds the mark, and Publish, which reads the description before it marks a pull request ready, then leaves it a draft. Nothing is built for this: it is how Publish reads the mark today.
- **The reading is #233's, unchanged.** Nothing here asks where a pull request was built, and nothing new is read. The mark keeps its text, `<!-- factory: owner-marks-ready -->`, which open pull requests already carry.
- **No workflow changes,** so it builds in the cloud, and its card moves to Ready as any other.
- **`spec`.** It adds a command and changes what `lunamill pr open --draft` does, and it is not small: a new command, the rules, two skills, and two docs pages come to more than 30 lines.
- **It needs a trace.** It changes what a session runs when it leaves a draft, in `rules.md` and two skills, so `lunamill-trace` reads it before the pull request is marked ready, or before it opens in the cloud.
- **No Threats section.** It names no new credential and gives no workflow write access. `lunamill pr draft` uses the sign-in `lunamill pr ready` and `lunamill ticket claim` use.
- **No mockup.** The look does not change: the two lines `lunamill pr draft` prints are plain, as every `lunamill pr` command's are, and `lunamill status` prints lines it prints today.
- **Build order.** It waited on #233, which merged on 2026-12-25 as pull request #240, so nothing blocks it now. No open ticket waits on this one. #204 changes "Small changes" in `rules.md`, the same file, and either can be built first.
