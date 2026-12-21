# Refine a ticket

Refining turns a ticket into something a session can build without asking
you anything. You answer only the decisions that are yours.

```agent
/lunamill-refine 12
```

## `lunamill-refine`

It works as a product manager, who challenges the ask and brings you only
your decisions, and a tech lead, who settles what the code and the rules
can answer. It reads the ticket, related open tickets, the code, your
`CLAUDE.md` files, and the spec when
[`specs`](../reference/config/specs.md#specs) is on.

**How it asks.** In your session, each decision is a choice with the
recommended answer first. It asks five questions at most: more means the
ticket is several, and it proposes the split.

**When you aren't in the session,** such as a refinement a workflow
started, it posts the questions as one comment on the ticket. Reply there
with the numbers you disagree with, and anything you leave alone goes
ahead as written. Approving it picks your replies up, or run
`/lunamill-refine 12` to settle them first.

**What it writes,** after your own text:

- Decisions, then [Acceptance criteria](../reference/glossary.md#acceptance-criteria), or a Spec for a change
  [your users will see](../concepts/specs.md#a-change-your-users-will-see).
  Each goes in a ticket field of yours instead when
  [`tickets.fields`](../reference/config/tickets.md#ticketsfields) names
  one.
- A blocked-by relationship for each ticket that must be built first.
- Mockups for a decision about the look, from your
  [`mockups` plugin](../concepts/plugins.md#mockups) if you have one.
- A `## Threats` section when the ticket names a credential your
  repository doesn't have, or write access for a workflow: what is held,
  who can reach it, and what stays exposed. Without one,
  `lunamill ticket refined` refuses the ticket:
  `missing: ## Threats, since the ticket names a credential this repository does not have: DEPLOY_TOKEN`.
  The [`credentials` policy](../reviews/credentials-policy.md#lunamills-own-policy)
  reads the pull request built from it.

When refinement is done, a comment on the ticket says so, and the ticket
stays In refinement, waiting on you. Read it, then approve it:
[build it](build.md) with `/lunamill-build 12`, or move it to Ready. A
session never does either unasked.

**To add questions,** write them under "Refining: this repository" in
your `CLAUDE.md`. To refine your own way,
[name your own refiner](../concepts/plugins.md#refiner).

## Several tickets at once

Name several tickets, and the session refines them side by side and asks
you everything in one list.

```agent
/lunamill-refine 51 52 53 54 55
```

Or let Lunamill take the next ones:

```agent
/lunamill-refine next 5
```

`next 5` takes the first five tickets in
[Backlog](board.md#the-six-states) that aren't
[waiting on another ticket](tickets.md#tickets-that-wait-on-another).
With a board they go in its order, top first, and without one, oldest
first.

The session starts one
[agent](../reference/glossary.md#agent-reviewer) for each ticket, its
reader, which reads the ticket and the code it would change and changes
neither. Five readers run at a time, and the next starts as one finishes.

**What comes back.** A ticket with no decision for you is refined without
a question. The others bring their questions in one list, each headed by
its ticket:

```text
#52 Let shoppers save a cart for later · 1 of 2
How long is a saved cart kept?

❯ 30 days (Recommended)   The ticket asks for 30 days, and the session cookie already lasts that long
  90 days                 Carts outlive the sign-in, so a shopper signs in again to see theirs
  Until they clear it     Nothing is ever removed
  Other
```

When you have answered, the session finishes each ticket and says where
they stand:

```text
Refined 5 tickets. Each waits for your approval, with its card In refinement.

  #    Questions  Cost
  #51  0          $0.12
  #52  2          $0.31
  #53  1          $0.18
  #54  0          $0.09
  #55  0          $0.14

Recorded while refining: #55 waits on #53, so its build starts after #53 merges.

To approve one, move its card to Ready, or tell me which to move:
"move 51, 54, and 55 to Ready".
```

Read each ticket, then approve it as you would one. Each ticket's cost
shows against that ticket in [`lunamill status`](status.md) and on the
board.

**A ticket the session leaves out** is named with the reason, and the
rest go on:

| The session says                                          | What you do                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------- |
| `#48 is closed`                                           | Nothing.                                                      |
| `#57 is being refined in another session`                 | Finish it in that session.                                    |
| `#58 not refined: it would take more than five questions` | Run `/lunamill-refine 58`, which proposes how to split it.    |
| `#55 not refined: its reader stopped`                     | Run `/lunamill-refine 55`. It stays In refinement until then. |
