# Design

## What it rests on

Each was checked on 2026-12-20, on Claude Code 2.1.310, by a headless session in a scratch folder with hooks that wrote their input to a file. Add each to section 3 of `packages/telemetry/MODEL.md`, as rule R9 asks.

- A `PreToolUse` hook on the tool that starts an agent gets `tool_name` `Agent`, `tool_use_id`, `session_id`, and `tool_input` with `subagent_type`, `prompt`, and `description` (**live**, and Claude Code's hooks reference).
- That hook can refuse the start: the agent does not run, and the session sees the reason (**live**).
- The `toolUseId` in the agent's `agent-ID.meta.json` is that same `tool_use_id` (**live**). Lunamill already reads it as a request's `agent` and a run's `run`.
- A `PreToolUse` hook on `Bash` inside an agent gets that agent's `agent_id` and `agent_type` (**live**).
- `SubagentStart` gets `agent_id` and `agent_type` only, and the agent's `.meta.json` does not exist yet when it runs (**live**). `SubagentStop` gets `agent_transcript_path`, beside which the `.meta.json` then is.
- An agent runs under its session's `CLAUDE_CODE_SESSION_ID` (**live**, in a desktop session).
- A session can continue an agent it started, with the agent's context kept, by sending it a message (Claude Code's sub-agents page). The skill falls back to a new reader where it cannot.
- The Agent tool was called `Task` before Claude Code 2.1.63 (sub-agents page), so the hook matches both.

In lunamill-ai/lunamill.ai, read on 2026-12-20 at commit `ef8ba21`: every query places a request by `w.session = r.session AND w.start < r.at AND r.at <= w.at` (`packages/db/src/placed.ts`, and `breakdown.ts`, `keys.ts`, `metrics.ts`), a `session` is text of at most 80 characters, and no page counts or names sessions. That is why line 26 needs no change there.

## Where it goes

- **`lunamill ticket next`:** a new case in `src/ticket.mts`, registered in `TICKET_STEPS` and `TICKET_ARGS` in `src/commands-list.mts` with `reads: "machine"`. It is not one of `STEPS`, which take a key. It reads as `snapshotLines` in `src/status.mts` does (`readAll` with the board and the label, and the open pull requests), keeps tickets whose `derive(...).status` is `Backlog`, and orders them as `selectToStart` in `src/poller.mts` does: `board.items.get(key)?.rank`, then `compareKeys`. Blockers come from `openBlockers` in `src/ticket.mts`, which gives none where the ticket system records none. Put the picking in a function of its own under `src/lib/`, tested without a ticket system.
- **`lunamill ticket refining` with several keys:** in `command()` in `src/ticket.mts`, where `STEPS` commands take `first` as the one key today. "Being refined in another session" is line 11's test: the newest marker is a `refining` whose session is not this one, and `isStale`, which `src/status.mts` uses, does not hold for what `derive(...)` gives. A newest marker of `waiting` or `refined` also derives In refinement, with "Waiting on you" as its session, and that ticket joins. The board sync starts for each ticket that joined (`RECORDING`, `syncedIn`).
- **The clock's batch:** a `batch?: string[]` on `Clock` in `src/lib/clock.mts`, read by `parseClock`. `startClock` in `src/ticket.mts` writes it, and `takeCost`'s `close` keeps it and names no ticket while it is there.
- **Which agent works for which ticket:** a file beside the clock, `work-agents-SESSION` in `sessionFiles().dir`, holding for each `toolUseId` its ticket, its agent type, when it was recorded, where its window starts, and where its ticket's next cost note measures from. It is read and written under `sessions.locked`, as the clock is.
- **The hook:** `lunamill guard agent`, a new word beside `commit`, `ticket-text`, `credentials`, and `permission` in `src/guard.mts`, `src/commands-list.mts`, and `src/cli.mts`, in a file of its own, `src/guard-agent.mts`. It refuses as the other guards do: the text on stderr and exit 2. It must be quick when there is nothing to do, since it runs before every agent of every session: read the clock, and return when it holds no batch and the agent is not a reader.
- **The hook's entry:** `factoryHooks` in `src/sync.mts`. `isFactory` already knows a `lunamill guard` command as Lunamill's. `tests/sync.test.ts` asserts the exact list of hook commands, and `tests/remove.test.ts` their removal. `hasFactoryHooks`, which `lunamill doctor` reads through `src/agent/claude-code.mts`, asks today only that each event has some entry of Lunamill's, and `PreToolUse` already has two: it has to ask for each entry of `factoryHooks`, by matcher and command.
- **The hooks' input:** `HookInput` in `src/guard-commit.mts` holds `cwd` and `tool_input.command` today. The reader's check needs `agent_type`, and `guard agent` needs `session_id`, `tool_use_id`, and `tool_input.subagent_type` and `prompt`. `src/reviewers.mts` has a `HookInput` of its own, which stays.
- **A reader's writes:** a new check in `guard` ("all") in `src/guard.mts`, with a word of its own, `reader`, beside the others, in a file of its own, reading `agent_type` and `tool_input.command`. Find the `lunamill` command in a shell line the way `src/guard-ticket-text.mts` does.
- **The printed note:** in the `waiting`, `cost`, and `refined` cases of `command()` in `src/ticket.mts`, after `d.out("posted")`, when the clock held a batch as the command began: `taken.note.text`.
- **Cost notes:** `measureSession` in `src/lib/usage.mts` works on bare texts and cannot filter by agent. `requestsOf(readSession(...))` gives each request with its `agent`. Give the `measure` dependency a way to count only some agents' requests, and to leave some out.
- **What is sent:** `sessionEvents` in `src/telemetry/session-send.mts` builds every event with one `place`. Give each transcript file its session: the agent's own when the file's `toolUseId` is recorded, the session's otherwise. `stretchesIn` takes the texts of one session at a time. The new ID is a function in `packages/telemetry/src/ids.mts`, made with `factId` like the others. The windows of line 24 close in `takeCost`'s `close`, `startClock`, `endSession`, and `sweep`, each of which already closes the session's own.
- **Reviewers' rows:** `src/reviewers.mts` records a run only while `clock.issue` is set. At `stop`, read the `.meta.json` beside `agent_transcript_path` for the `toolUseId`, and use the ticket recorded for it. At `start`, with a batch, record nothing.
- **The reader:** `agents/lunamill-ticket-reader.md`. Its tools are `Read`, `Grep`, `Glob`, `Bash`, `Write`, and `Skill`, without `Agent`, and it names no model, so it runs on the session's. It does not restate the refine skill: it says to read `.claude/skills/lunamill-refine/SKILL.md` and do its steps 0 to 2 for its one ticket, and to write the body as step 4 shapes it. It says what it leaves to the session: step 0's `lunamill plugins refiner` and `refining` marker, every command that writes to a ticket, the readiness check, and asking the owner anything. Add it to the `CORE` list in `tests/sync.test.ts`.
- **The skill:** `skills/lunamill-refine/SKILL.md` gains a section, "Several tickets", and its description says it takes several. Then `node bin/lunamill.js sync`, and commit both.
- **This repository's own files,** edited where they are: `.claude/skills/dx-first/SKILL.md` gains "Run by a reader", and `CLAUDE.md`'s "Refining: this repository" says a reader runs `dx-first` that way for a ticket whose draft comes first.
- **The docs:** the section and rows in `## Proposed docs`, the `lunamill ticket refining` row, and the agents table in `docs/reference/skills.md`. `packages/telemetry/MODEL.md` gains the facts above in section 3, and in section 2 a line under "Lunamill holds what the work was for": which ticket an agent of a batch works for, kept in the session's files, and sent as that agent's own windows.

## Contracts

- **The line that ties an agent:** `lunamill-ticket: KEY`, alone on the first line of the prompt, KEY as `tickets.key` reads it.
- **What the session gives a reader,** after that line: a folder of its own to write in, made by the session outside the repository's tracked files, and whether a person is in the session.
- **What a reader hands back:** a first line of `result: refined`, `result: questions`, `result: split`, or `result: first`, then:
  - `refined`: the path of the body it wrote, whether the ticket gets the `spec` label, and each blocker to record, with its reason.
  - `questions`: the same, with the defaults standing in the body, and five questions at most, each with its options, the recommended one first, and what a user would see for each. A mockup is a file in its folder, named by its question. For a ticket across repositories, its one question is which repositories and in what order, with the list it found as the default, and no body yet: the session records the answer with `lunamill ticket repositories N --set`, runs `lunamill workspace N`, and continues the reader with the folders it printed.
  - `split`: the split it proposes, as its one question.
  - `first`: the step `CLAUDE.md` puts before refinement, what it wrote for it, and where.
  - A reader that ends any other way has failed.
- **The session's own ID for an agent:** `factId("agent-session:" + session + "|" + run)`.
- **The clock:** `{ issue: null, pr: null, stage: "refine", batch: ["51", "52"], start, prRepo: null }` in a batch.

## What the skill's new section says

It is prose, checked by the trace and the side-by-side comparison, and it follows `## Proposed docs`:

1. `lunamill plugins refiner` first, as today. When the repository names its own refiner, say that refining several at once is `lunamill-refine`'s, and stop.
2. With `next COUNT`, run `lunamill ticket next COUNT` and say what it chose and passed over.
3. Run `lunamill ticket refining` with every key, and say which could not join. When one ticket is left, by `next` or after the others were passed over, refine it as one ticket, as the rest of the skill says: a batch is two tickets or more, and a reader is refused without one. Otherwise send the start message.
4. Start one `lunamill-ticket-reader` for each ticket, five at a time, all in one message where they start together.
5. For each `refined` result: write the body with `lunamill ticket edit`, add the label, record the blockers, run `lunamill-ticket-readiness` with the ticket's line first, hand its findings back to the reader, twice at most, and post the closing comment with `lunamill ticket refined N --before-file`.
6. Send the summary, the mockups, then the questions with `AskUserQuestion`, four to a call, each headed by its ticket. A `split` is not asked: the summary names the ticket and says to refine it alone.
7. Continue each reader with its answers, by a message to it where the coding agent can, and otherwise by a new reader given its folder and the answers. Then step 5's writes and check, and `lunamill ticket refined N`.
8. For each `first` result: give the owner what the reader wrote, as the step's own skill says a session does, and run `lunamill ticket waiting N`.
9. Send the finish table, with each ticket's Cost from the line its `refined` or `waiting` printed (line 32), the blockers recorded, and how to approve. Then `lunamill skill end lunamill-refine`.
10. With nobody in the session: no list. Each `questions` result goes out as that ticket's comment round, as "In a comment, otherwise" says, with `lunamill ticket waiting N`.

No ticket's Spec lines are listed for the owner in a batch.

## States

A ticket of a batch is, in turn: named; joined or passed over; being read; then refined, or waiting on answers, or waiting on its draft, or not refined (a split, or a failed reader). Only `joined`, `refined`, and `waiting` are written anywhere, as the `refining`, `refined`, and `waiting` markers. The rest live in the session.

The clock is on one ticket, on a batch, or on nothing. `refining` with several keys moves it to a batch, and `claim` or `refining` with one key moves it off.

## Edge cases

- A reader continued after its window closed: its later requests fall in its next window, which starts where the last ended.
- A reader whose transcript has no entry since its window's start: no window is closed for it, so none is empty.
- A session killed in a batch: `lunamill session-end` or the sweep closes each agent's window at the session's last transcript entry, as it closes the session's own.
- The same ticket named in a second batch of one session: its earlier agents stay recorded, and its cost note keeps counting from the session's last note on it.
- A reader's record lost while its transcript remains: a later send would put its requests under the session, but a request's `id` does not change, so the dashboard keeps the first.
- A prompt whose first line only looks like the tie, such as one with trailing words: it is not the line, and a reader is refused.
- `lunamill ticket next` with cards that have no place on the board: they share one rank, so they fall back to key order.
- A hook that fails to run: a reader starts untied, and its spend counts under the session. The guard's refusal is the only thing that stops this, so `lunamill doctor` must fail without the hook.

## Risks and rollback

- **A reader's spend on the wrong ticket.** The tie is made from the reader's own prompt, before it runs, and refused when it names no ticket of the batch. A wrong tie can only come from the session writing the wrong key on a reader's first line.
- **Double counting.** Line 31 keeps an agent's requests out of every note measured by time, and line 27 keeps its working time out of the session's.
- **An existing send changing.** `tests/telemetry-session-fixture.test.ts` asserts `sessionEvents` equals the fixture exactly: with no agent recorded it must not change.
- **Rollback:** remove the "Several tickets" section from the skill. With no batch, the hook records nothing and refuses only a reader, and no reader is started.

## Dependencies

No owner-only step. No open ticket has to be built first, and none waits on this one.

Build it in a session on a person's machine: the side-by-side comparison needs a real batch, with the hooks, which a session in the cloud does not run.
