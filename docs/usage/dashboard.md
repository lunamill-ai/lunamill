# The dashboard

_Early access: app.lunamill.ai is invite-only for now._

[app.lunamill.ai](https://app.lunamill.ai) shows what your tickets cost and
where the time went, from what [usage reporting](README.md) sends. Sign in with the code host account you used for
`lunamill login`: it shows what
that account's machines and builds sent. To see your whole team's work, join
[your organization's shared dashboard](cloud-builds.md#whose-dashboard-it-shows-on).

| Page                | What it answers                                                                                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Overview            | What does a completed ticket cost, how long does one take, what did we spend, and how many did we complete, against the period before? |
| Breakdown           | Which stage, skill, agent, and model took the money and the time?                                                                      |
| Tickets             | What did each ticket cost, by stage, and how long did agents work on it?                                                               |
| A ticket's own page | What ran when, on a timeline from the first stage to the last, and where did it wait for CI?                                           |
| Machines            | Which machines and builds in the cloud send here, and with which keys?                                                                 |

A stage is one part of a ticket's work, such as refining it, building it, or
reviewing it. When a skill of your own ends too early on the timeline,
[mark where it ends](what-is-sent.md#marking-where-your-skill-ends).

## What the numbers mean

- **Cost** is what the same work would cost pay-as-you-go, at the model's API
  list prices. If you pay by subscription, you likely paid less.
- **Agent working time** is time an agent spent working. It leaves out the
  waits for you, for CI, and for a review.
- **Cycle time** is how long a ticket took, waits included: from when its spec was
  ready for you, or its build started, until the ticket was completed. For a
  pull request, it is from when it opened until it merged.
- **A completed ticket** is one your ticket system closed as completed. One
  closed as not planned isn't counted as completed, but what it cost is still
  in what you spent.

## Keys

The Machines page lists each machine that ran `lunamill login`, and each key
`lunamill init` made for builds in the cloud, such as `GitHub Actions: acme`.

Revoke a key there when you lose a machine. It can't be undone: that machine sends nothing until someone runs `lunamill login` on it
again. What it already sent stays, and there is no way to have it deleted
yet.

You can revoke only your own keys. When someone leaves your organization, what
they shared stays on its dashboard, and only they can revoke their machine's key.
If they confirmed the code for builds in the cloud, delete the secret
([Turn it off](cloud-builds.md#turn-it-off)), and have someone else run
`lunamill init --org` again.
