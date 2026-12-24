# The workflow

Every ticket takes the same path, from an idea to a merged pull request.
You write the ticket and answer the questions refinement asks, then make
two decisions: approve its spec, and merge its pull request. A session of your
coding agent does the rest.

## From a ticket to a merge

```mermaid
flowchart TB
    write(["You write a ticket"]) -->|"/lunamill-refine 12"| refine["Refine on your machine"]
    refine --> approve(["You approve the spec"])
    approve -->|"/lunamill-build 12"| local["Build on your machine"]
    approve -->|"Ticket to Ready column"| remote["Build in the cloud"]
    local --> review["Review"]
    remote --> review
    review -->|"Review passes"| merge(["You merge it"])
    classDef yours fill:#1d4ed8,color:#fff,stroke:#1d4ed8
    class write,approve,merge yours
```

Here 12 is the ticket's number. Once you approve the spec, a build runs
with no help from you: on your machine once you run `/lunamill-build 12`,
or in the cloud once you move the ticket to Ready on your board. Building in the
cloud needs a board and [builds from the board](../cloud/builds-from-the-board.md)
turned on.

| Step                           | What you get                                                                                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [Write a ticket](tickets.md)   | A ticket that says what you want, and why                                                                                                    |
| [Refine](refine.md)            | The ticket rewritten as numbered "when this, then that" lines, once you answer its questions                                                 |
| [Build](build.md)              | A tested change in a pull request                                                                                                            |
| [Review and answer](review.md) | Comments from you, your team, and the [automated review](../reviews/automated-review.md) if it's on, each one fixed or answered by a session |
| [Merge](merge.md)              | The change on your default branch, and the ticket closed. [Some changes merge themselves](../reviews/auto-merge.md)                          |

A build that stops waits for you, and so does a refinement with questions
for you. [See where things stand](status.md) shows what each ticket is
waiting on. When you correct a session, [it notes what was
wrong](corrections.md).
