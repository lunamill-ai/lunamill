# See where things stand

`lunamill status` shows each ticket with Lunamill's
[label](tickets.md#which-tickets-are-lunamills) under its
[state](board.md#the-six-states). Each row says how long it has been
there, what it has cost, and which session has it.

```bash
lunamill status
```

```text
  #     Title                                                Time in status  Cost   Session

Backlog  1
  #51   Add a dark mode toggle                               3d

In refinement  1
  #63   Let shoppers save a cart for later                   4d                     local 502d66cf
        ⚠ stale

In progress  1
  #127  Turn the pull request review on with true            4m              $1.20  local 749cadda
```

`lunamill status --watch` reads it again every 15 seconds.

**⚠ stale** means a session has held the ticket in its state for over a
day. If it closed or crashed, start the command again in a new session
([Troubleshooting](../maintain/troubleshooting.md#the-session-was-closed-or-crashed-partway)).

**Waiting on you** in the Session column means nothing moves until you
act: a refinement waits for your answers or your approval, a build
stopped, or a build in the cloud left its pull request a draft for you to
mark ready. For that draft, the line under the ticket says `draft`. For
the others, the ticket's last comment says which.

When a token stops working within 30 days, `status` says when, and
[Troubleshooting](../maintain/troubleshooting.md#lunamill-status-says-a-token-stops-working-soon)
says what to do. A [board](board.md) shows the same picture, and every
other everyday command is in [Commands](../reference/cli.md#every-day).
