# Proposal

From [lunamill-ai/lunamill#208](https://github.com/lunamill-ai/lunamill/issues/208), whose `## Proposed docs` shows what a developer types and sees.

## Why

Refining takes one session for each ticket, started by typing `/lunamill-refine N`, and the owner stays in that session to answer its questions. So a person works one or two tickets at a time.

Across the 56 tickets finished from November 23 to December 4, 2026, read from the times of Lunamill's own comments on them: one ticket was being refined or built for 95 hours, two for 68 hours, and three or more for 5 hours. The typical refinement took 12 minutes, so the limit is the person's attention, not the work.

The owner's words: "how do we take lunamill to the next level and allow us to work on a lot more things at once without me having to babysit one ticket at a time, opening up a session to refine one session to go ahead and build."

## What Changes

- Several tickets are refined at the same time, from one request.
- Their questions come back as one list, each with a recommended answer.
- A ticket with no questions comes back ready to approve.

## Decisions

- **Which repositories:** lunamill-ai/lunamill alone. The owner first chose both it and lunamill-ai/lunamill.ai, on being told the dashboard could not place readers that run at once, then chose this one alone on 2026-12-20, once a way was found that needs no change there (next line).
- **How a reader's spend reaches its own ticket on the dashboard:** Lunamill sends each reader as a session of its own that worked one ticket. The dashboard places spend by session and time, so it already handles that, as it handles five sessions run side by side today. The other way, a new fact saying which ticket an agent worked on, would have changed the dashboard's cost queries in about eight places. A technical call, and the owner's choice of one repository rests on it.
- **Nobody in the session:** each ticket's questions go as one comment on that ticket, and a ticket with no questions is refined. The owner chose this on 2026-12-20.
- **What a developer types and sees** is `## Proposed docs`, settled by the owner on 2026-12-20, each choice marked where it sits.
- **Who does a ticket's work:** its reader. It reads, drafts the body, and folds the answers in. The session gathers the questions, asks them, and runs the commands that write. So nearly all of a ticket's cost is its reader's, and the session's context stays small with five tickets open. A technical call.
- **What the session itself spends in a batch belongs to no ticket,** as `## Proposed docs` says. On the dashboard it counts toward the refine stage, and toward no ticket.
- **How a reader is tied to its ticket:** by the first line of the prompt that starts it, `lunamill-ticket: KEY`, read by a hook before the agent starts. The hook refuses a reader that names no ticket of the batch, so no reader runs untied. A technical call, checked live on 2026-12-20 ("What it rests on", under Design).
- **A reader cannot write to a ticket through Lunamill.** The guard refuses a reader's `lunamill` commands that write to a ticket or a pull request. `## Proposed docs` first said only its instructions stop it: the guard can, since a hook is told which agent runs a command. Its instructions alone still cover a write that goes around Lunamill, such as the code host's own command.
- **The reader runs on the session's model,** as a refinement does today, so a ticket costs about what it costs now. A technical call.
- **The name:** the agent is `lunamill-ticket-reader`, beside `docs-reader` and `lunamill-credentials-reader`, the read-only agents here.
- **Tickets the owner names are checked by `lunamill ticket refining` itself,** which takes several keys and passes over one that can't join. `## Proposed docs` had left the spelling open.
- **The finish table's Cost is what the session has used on that ticket,** the figure in the cost note on it. In a batch, the command that posts the note also prints it, since `lunamill status` reads a ticket's Cost from the board, which the sync fills in later, and which a repository without a board does not have.
- **Without a board, "oldest first" is by key, lowest first,** the order the poller already uses within one place on the board. A ticket holds no time of creation in Lunamill.
- **Build order:** no open ticket has to be built before this one, and none waits on it.

## Not in this change

- No change to lunamill-ai/lunamill.ai.
- No refinement in the cloud, no sessions Claude Code runs in the background, and no cloud build started on approval, as `## Proposed docs` lists.
- No setting for how many readers run at once.
- No row in `lunamill status` for a reader's run, and none for an agent of a batch while it is still running: its own record does not exist yet when it starts ("What it rests on").
- No refusal of a reader's write that goes around Lunamill, such as the code host's own command.
- Nothing for a coding agent that runs no hooks: there a reader cannot be tied to its ticket, and this ticket leaves that as it is.

**Checked by review, not by a test:** the session's messages in a batch, which are the refine skill's text, read as the transcripts in `## Proposed docs` (the builder's "Mockup and result" comparison in the pull request, from a real batch on scratch tickets).
