# When you correct a session

When you tell a [session](../reference/glossary.md#session) it got
something wrong, it writes that down on the ticket. If you correct the same
session three times about the same thing, it changes its approach. There is
nothing to turn on.

## What it writes

The first correction adds a comment to the ticket, and each one after adds
a note to it:

```markdown
**Corrections on this ticket**

1. While refining: I offered three designs when you asked for one.
2. While building: I named the setting after the code, not after what it
   does.
3. While building: I named a command after the code. Same problem as 2.
```

The notes are in the session's words, and never quote you or name you. In a
public repository anyone can read them. They can't be turned off, but you
can edit or delete the comment.

A session adds a note when you:

- tell it something it did or proposed is wrong, or more than you wanted;
- say you can't follow it;
- turn down everything it offered;
- have to ask for something it should have told you, such as what to run
  next.

A person's review of a pull request counts too, on your machine or in the
cloud. The automated review's findings don't.

**Before there is a ticket,** the session keeps its notes on your machine.
It adds them to the first ticket it works on, or to its pull request.

## The third time

The session tells you what keeps going wrong and shows you a different
approach in the same message. It doesn't wait for you to agree:

```text
That's three designs you've turned down, and each one added a new page. Here
are two that don't:
…
```

Each new session starts counting from none, and a run in the cloud only
writes notes. If something is down, such as your site, the session gets it
running first.

## When it misses one

A session decides what to note, and doesn't stop to tell you. If you think
it missed one, say so, and it confirms:

```agent
Note that as a correction.
```

[`lunamill corrections list 12`](../reference/cli.md#every-day) prints the
notes on ticket 12.
