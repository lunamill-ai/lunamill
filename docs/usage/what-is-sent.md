# What is sent

_Early access: app.lunamill.ai is invite-only for now._

This page lists every field [usage reporting](README.md) sends, who can see
it, and what is never sent. Each fact goes as one event, such as this request
to a model:

```json
{
  "id": "0b6f3c1e-8a52-5d0e-9c1f-2f4f7a1f6f0d",
  "v": 1,
  "type": "session.request",
  "at": "2026-12-24T14:02:11.402Z",
  "where": "local",
  "repo": "acme/web",
  "ticket": null,
  "pr": null,
  "stage": null,
  "session": "5f0c2d0e-7f4b-4c64-9a53-0c1f0f8f6b1a",
  "lunamill": "0.9.0",
  "skills": "3fa1c07b92de",
  "data": {
    "model": "claude-opus-5-5",
    "input": 12,
    "cacheWrite5m": 0,
    "cacheWrite1h": 2164,
    "cacheRead": 88410,
    "output": 412,
    "usd": 0.0698,
    "agent": null
  }
}
```

`lunamill telemetry show` prints the events still waiting on your machine,
exactly as they will go. That is usually none, since they go as soon as they
are made. There is no preview before you sign in.

## Who gets it, and for how long

- **It goes to lunamill.ai,** at `api.lunamill.ai`, and onto the
  [dashboard](cloud-builds.md#whose-dashboard-it-shows-on) of the account that
  signed in, which only that account can open.
- **When you join your organization's shared dashboard,** everyone else who
  joined it sees what you did in the organization's repositories, under your
  username, including what you sent before you joined.
- **Lunamill runs lunamill.ai** and can reach what is stored there. Its [privacy
  page](https://www.lunamill.ai/privacy) says who else handles it.
- **It is kept until it is deleted:** [by you, on your own dashboard, and by an
  owner, on your organization's](dashboard.md#delete-what-was-sent).
- **Nothing a session did before you signed in is sent**
  ([Turn it on](README.md#turn-it-on)).

## What is never sent

- Your code, a diff, or a file's name or path.
- A prompt, a reply, or any part of a transcript.
- A ticket's or a pull request's title, text, or comments.
- A branch's name, or a workflow's.

Lunamill drops any field this page doesn't list before it writes the event,
and lunamill.ai drops it again when it arrives.

## What names you or your work

- **Your repository's name,** with its tickets' and pull requests' numbers. A
  repository that sets
  [`telemetry: false`](../reference/config/telemetry.md#telemetry) is still
  named, with the ticket's number, when one of its tickets is built in another
  repository that sends usage.
- **Every session on a machine that is signed in,** from the moment it
  signed in, whether or not it works a ticket, in each repository that uses
  Lunamill.
- **Every pull request in the repository,** your teammates' included, once
  [builds in the cloud](cloud-builds.md#the-report-job) report: its number and
  dates, and never who opened it.
- **The history of a pull request or a ticket you work on,** when a session
  runs a `lunamill` command on it, from before you signed in too: each state
  it reached and each CI run, with its date, as your code host records them.
- **Commit hashes,** on CI runs.
- **The names of your repository's own skills and agents,** such as
  `deploy-preview`, and of plugins from a marketplace your repository adds,
  a private one included ([Which names are sent](#which-names-are-sent)).
- **Your machine's name,** once, when you sign in, to label its key. It is in
  no event.
- **Your code host account's ID, username, and public name,** when you sign
  in. Your email address is not asked for.

## What every event carries

| Field      | What it holds                                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | The event's ID. The same fact always gets the same ID, so one sent twice is stored once                                                 |
| `v`        | The version of this list                                                                                                                |
| `type`     | Which event it is, from [the table below](#each-event)                                                                                  |
| `at`       | When it happened                                                                                                                        |
| `where`    | `"local"` for your machine, or `"cloud"`                                                                                                |
| `repo`     | The repository, as `owner/name`                                                                                                         |
| `ticket`   | The ticket's number or key                                                                                                              |
| `pr`       | The pull request's number                                                                                                               |
| `stage`    | `refine`, `build`, `review`, `answer`, `conflict`, `dependency`, or `other`                                                             |
| `session`  | The coding agent's ID for the session                                                                                                   |
| `lunamill` | Lunamill's version                                                                                                                      |
| `skills`   | A short fingerprint of your repository's skills, agents, and rules, which changes when they do. It can't be turned back into their text |
| `data`     | What this kind of event adds                                                                                                            |

## Each event

| Event             | What happened                                                                           | What its `data` holds                                                                                                                                                             |
| ----------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `session.request` | A session made one request to a model                                                   | `model`; the tokens, as `input`, `cacheWrite5m`, `cacheWrite1h`, `cacheRead`, and `output`; `usd`, their price; and `agent`, which is `null`, or the ID of the agent that made it |
| `session.working` | An agent was busy, with no wait, from `start` to `at`                                   | `start`                                                                                                                                                                           |
| `session.work`    | From `start` to `at`, what the session did was for this ticket, pull request, and stage | `start`                                                                                                                                                                           |
| `run.started`     | A skill or an agent started                                                             | `run`, `kind`, `name`, `source`, and `parent` ([Skills and agents](#skills-and-agents))                                                                                           |
| `run.ended`       | It ended                                                                                | `run` and `ended` ([Skills and agents](#skills-and-agents))                                                                                                                       |
| `stage.ended`     | A run in the cloud ended                                                                | `outcome`, which is `pr`, `stopped`, `nothing`, or `failed`, and `ms`, how long it took                                                                                           |
| `session.usage`   | A run in the cloud used a model, sent as one total when its requests can't be read      | `model`, the same tokens and `usd`, `turns`, and `ms`                                                                                                                             |
| `ticket.status`   | A ticket reached a step, such as its spec being refined                                 | `to`, the step, which is `refining`, `waiting`, `refined`, `ready`, `claimed`, `stopped`, or `ended`; and `from`, which is always `null`                                          |
| `ticket.state`    | A ticket is open, completed, or not planned                                             | `state`                                                                                                                                                                           |
| `pr.state`        | A pull request opened, was marked ready, was made a draft, merged, closed, or reopened  | `state`, and `draft`, whether it opened as a draft                                                                                                                                |
| `pr.ticket`       | A pull request builds a ticket                                                          | Nothing more                                                                                                                                                                      |
| `ci.run`          | One CI run finished                                                                     | `commit`; `workflow`, a number your code host gave the workflow, never its name; `start`; and `result`                                                                            |

An older Lunamill also sends `stage.started`; `session.active`, with `ms`, how
long agents worked; and `ci.result`, with `passed` and `ms`, how long it took.

The list is one file,
[`schema.mts`](https://github.com/lunamill-ai/lunamill/blob/main/packages/telemetry/src/schema.mts).
Lunamill builds each event with it, and lunamill.ai checks what arrives with
the same file.

## Skills and agents

Lunamill sends when each [skill](../reference/glossary.md#skill) and agent
started and ended, so the dashboard can show what each one cost. The agents
are any a session starts: its reviewers, and the coding agent's own, such as
`Explore`.

```text
{"type":"run.started","at":"2026-12-24T14:00:12.904Z", … ,"data":{"run":"toolu_01Hx7qR2mVd9KpT4sWc8bN3e","kind":"skill","name":"lunamill-refine","source":"lunamill","parent":null}}
{"type":"run.ended","at":"2026-12-24T14:12:29.611Z", … ,"data":{"run":"toolu_01Hx7qR2mVd9KpT4sWc8bN3e","ended":"skill-end"}}
```

The `…` stands for the fields every event carries.

| Field    | What it holds                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------- |
| `run`    | An ID for this one use of the skill or agent, which its two events share                                                |
| `kind`   | `skill` or `agent`                                                                                                      |
| `name`   | The skill's or agent's name. A `personal` one has none                                                                  |
| `source` | Where it comes from: `lunamill`, `repository` for your own, `plugin`, `built-in` for the coding agent's, or `personal`  |
| `parent` | The `run` of the skill or agent it ran inside, or `null`                                                                |
| `ended`  | How its end is known: `exact` for an agent, `skill-end` when the skill marked it, or `rule` when Lunamill worked it out |

### Which names are sent

These names are sent:

- Lunamill's own skills and agents, and the coding agent's built-in ones.
- Your repository's own, under `.claude/`.
- Plugins from the coding agent's official marketplace.
- Plugins from a marketplace your repository adds, under
  `extraKnownMarketplaces` in `.claude/settings.json`, a private one included.

To send none of them, set
[`telemetry.detail: stages`](../reference/config/telemetry.md#telemetry). Each
request to a model is still sent, with its tokens and its cost, but not which
skill or agent made it. The names from that time are never sent, also after you go
back to the default, `skills`.

Anything else is sent as `personal`, with no name, such as a skill in your
home folder.

## Marking where your skill ends

Put `lunamill skill end` and the skill's name in front of the last command in
its `SKILL.md`, such as `.claude/skills/deploy-preview/SKILL.md`:

```markdown
## 6. Deploy and report

Run `lunamill skill end deploy-preview && npm run deploy:preview`, then
report what was deployed.
```

Without it, a skill of yours counts as ended when the session next runs a
`lunamill` command or starts another skill, or at the session's end. So a skill
that runs `lunamill` commands itself is cut short, and needs the mark most.

- **Put it in front of the last command,** so it counts even when that command
  fails. What the skill does after that, such as its report, isn't counted as
  the skill's. As a step of its own, it costs one more request to the model.
- **Where the skill can stop early,** put it in front of the last command
  before that stop. Where there is no command, write
  "Run `lunamill skill end deploy-preview`, then stop."
- **Use the name you type as a slash command,** such as `deploy-preview` for
  `/deploy-preview`, and a plugin's as `plugin:skill`.

To check it, open the ticket on [your dashboard](https://app.lunamill.ai)
once a session that used your skill has reported its cost. On the timeline, a
skill that marks its end stops in a solid bar, and one whose end Lunamill
worked out fades out.
