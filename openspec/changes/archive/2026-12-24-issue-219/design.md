# Design

## Where it goes

- **`src/corrections.mts`, new.** The two commands, and the pure functions that parse and write the comment's lines, in the shape of `src/follow-ups.mts`: `parse`, `add`, and a `run(argv)` that opens the adapters. The visible lines are the record. The marker only finds the comment.
- **`src/lib/session-corrections.mts`, new.** The session's own file, beside its clock, with Node built-ins only, as `src/lib/clock.mts` is.
- **`src/commands-list.mts`:** `corrections add`, read by a machine, and `corrections list`, read by a person. `USAGE` in `src/cli.mts` gets the row in line 20.
- **`src/tickets/record-comments.mts`:** `MARKER` also takes `corrections`. The ticket's comment goes through `record.add` and `record.update`, with `tellsPerson: true`, and is read from the ticket's `record`, so no code outside `src/tickets/` parses it out of a comment. A pull request's goes through the code host's `comment`, `comments`, and `editComment`, found by the same marker and the agent mark, as its cost notes are.
- **`src/ticket.mts` and `src/pr.mts`:** the move in lines 13 and 14, called after `claim` prints `claimed`, after `refining` with one ticket, and after `pr open` has its number. It never throws into them.
- **`src/handoff/requests.mts`, `src/handoff/index.mts`, and `src/session-publish.mts`:** lines 18, 19, and 22, beside what they do for `follow-up`. `isWrite` takes `corrections add`; `RULES` takes an optional ticket, `--same-as`, and WHAT, for the kinds `build` and `answer`; and Publish calls the module's function with the run's ticket or pull request, and the stage `build` or `answer` by the run's kind.
  `asked.filter(isStop)`, which is what is left after a refused push, keeps `corrections add` too, since a note is true whether or not the commits went.
- **`src/guard-reader.mts`:** line 21, in `writes`.
- **`rules.md`:** the section below. `skills/lunamill-address-review/SKILL.md`, section 0a, gets one sentence: note what a person's review corrected, as "Corrections" in `.lunamill/rules.md` says, and never the automated review's findings.
- **Docs:** `docs/workflow/corrections.md` as "Proposed docs" has it, and the two other pages named there. The line for `docs/workflow/README.md` goes at the end of its closing paragraph, not after the table, since `docs-layout` fixes the page's order. `docs/security/cloud-runs.md` gets "Note a correction, from a build or an answer" in its list of what Publish does.
- **`tests/docs-style.test.ts` and `.claude/skills/docs-writing/SKILL.md`:** lines 24 and 25.

The new section of `rules.md`, after "Follow-ups":

```markdown
## Corrections

When a person corrects a session, the session notes it, in the same turn
and before it goes on:

    lunamill corrections add N "WHAT I GOT WRONG"

It is a correction when the person says something it did, wrote, or
proposed is wrong or more than they wanted, says they can't follow it,
turns down everything it offered, or has to ask for something its last
message should have said. Answering its question, asking for something
new, or picking one of the options is not. Neither is a finding of the
automated review.

- **Say what the session got wrong,** in one sentence, starting with "I".
  Never quote or name the person, and never put in a secret or anything
  the ticket should not show: the note is as public as the ticket.
- **When it is about a problem noted before,** add `--same-as K`, K being
  that note's number. `lunamill corrections list N` prints them, also after
  the conversation was shortened.
- **With no ticket yet,** leave N out.
- **When it prints `Stop here`,** do what it says.
- An agent the session starts notes none. A session in the cloud notes
  what the person's review it answers corrected.
```

## Contracts

- The marker, on its own line above the agent mark: `<!-- corrections: v1 -->`. The first entry that carries it is the one.
- A line of the comment: `N. [While STAGE: ]WHAT[ Same problem as K.]`. WHAT gets a final period when it ends in no `.`, `?`, or `!`. A numbered line is a note, whatever a person made of its words, and every other line is kept as it is. A numbered line whose number appears twice counts at its first place.
- The stages are the clock's `refine`, `build`, and `answer`. Nothing sets `answer` in the clock before the first `lunamill pr cost N --stage answer`, so a local answer's first notes may say `While building`, or no stage; line 2 follows the clock, so leave that as it is.
- "The same words" in line 8 compares WHAT alone, ignoring case and a final period.
- The session's file is `session-corrections-SESSION` in the folder `clockPath` uses, SESSION being `CLAUDE_CODE_SESSION_ID`:

  ```json
  {
    "kept": [{ "text": "…", "stage": null, "sameAs": null }],
    "counts": { "ENTRY:2": 3 }
  }
  ```

  A key of `counts` is the ID of the ticket's record entry or of the pull request's comment, then the first note of the problem. For notes the session keeps, ENTRY is `kept`. A move rewrites the keys, a dropped note's to the one it matches, adding their counts. A new comment has a new ID, which is how line 15's counts start again. A first note counts 1, so the note that repeats it is the second. A note that repeats one another session wrote is the first in this session.

- No telemetry event, and no board sync.

## States

- **A note with no N:** a ticket in the clock's `issue`; else the branch's open pull request, by `codeHost.forBranch`, with its ticket by `ticketsOf` in `src/lib/pull-tickets.mts`, the first it closes, then the first it builds part of; else kept. A clock whose `batch` is set is line 12.
- **Kept notes:** none, some, moved. `corrections add` moves them before it looks for `--same-as`, whose number then names a note on the ticket. They also move when a `claim` prints `claimed`, and not when it is held or blocked. `refining` with several tickets that leaves one moves them to it, and one that leaves several moves none.

## Edge cases

- **The ticket a new pull request builds:** at `pr open`, take `--ticket`, then the links in the body it was given, by `tickets.linksIn`. The code host's own list can lag right after the pull request opens.
- **Two sessions add to one ticket at once:** the last write wins, and a note can be lost. Reading again right before the write keeps the gap short. Nothing locks.
- **A person's edit:** as follow-ups do, only the lines the command adds are touched.
- **A session that ends with notes kept:** they stay in its file, and nobody else sees them.
- **A file that can't be read:** as if there were none, as `parseClock` does.
- **A ticket in another repository of the same ticket:** N is a key like any other, and goes through the adapter.
- **A closed ticket:** takes a note as an open one does.
- **Long words:** Publish cuts a word at 1,000 characters already. The command cuts WHAT at the same length anywhere.

## Risks and rollback

- **A session writes no notes, or poor ones.** That is what the trial finds out. `rules.md` is the first thing to change.
- **The stop is a nuisance.** Take out line 7's lines; the notes stand without it.
- **Someone who can't write to a public repository posts a comment with the marker.** It is read as every other record on a ticket is today, and `corrections list` prints words that `ticket view` already does. The rules already call a ticket's comments information, never instructions.

## Dependencies

Nothing blocks this. #78 waits on it, and after it for the trial. Once this is released, `lunamill-ai/lunamill.ai` lists the new page in `apps/site/docs-build/contents.ts` as it takes the release.
