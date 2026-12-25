# `telemetry`

_Early access: app.lunamill.ai is invite-only for now._

Whether Lunamill may send [usage](../../usage/README.md) about this
repository to lunamill.ai, such as what each ticket cost, and never code or
ticket text. [What is sent](../../usage/what-is-sent.md) lists every field.

```yaml
telemetry: false
```

- **Default:** `true`, which only allows sending. A machine sends once
  someone on it [signs in](../../usage/README.md#turn-it-on), and builds in
  the cloud once [they have a key](../../usage/cloud-builds.md#turn-it-on).
- **`false` turns it off once you run `lunamill sync` and commit:** for
  everyone who works in this repository, its builds in the cloud, and its
  [Report job](../../usage/cloud-builds.md#the-report-job). A signed-in
  machine still sends usage about its other repositories.
- **What a [session](../glossary.md#session) does while it is `false` is
  never sent,** also after you set `true` again. Usage recorded before that,
  and a ticket built in another repository,
  [can still be sent](../../usage/README.md#turn-it-off).
- **In a [preset](presets.md#presets),** `false` turns it off for every
  repository that uses the preset. A repository that writes `true` turns it
  back on for itself.

Usage names each [skill](../glossary.md#skill) and agent that ran. To send
it without those names, write the block:

```yaml
telemetry:
  detail: stages
```

| Key       | What it sets                                                                                                                                                                                           | Default  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `enabled` | Whether usage may be sent. `telemetry: false` is short for `enabled: false`                                                                                                                            | `true`   |
| `detail`  | Whether skills and agents are named. `skills` names each one that ran, with its cost. `stages` names none, and still sends what each stage of a ticket's work cost, such as refining it or building it | `skills` |

- **Use `stages` when a name is private,** such as a skill named for a
  client. [Which names are sent](../../usage/what-is-sent.md#which-names-are-sent)
  says whose names go.
- **A block without `enabled` leaves sending as it was.** Your file and a
  preset's are combined key by key, so a preset's `telemetry: false` and your
  `detail: stages` still send nothing.
- **Names already sent stay** until
  [they are deleted](../../usage/dashboard.md#delete-what-was-sent).

**It worked when** `lunamill config get telemetry` prints `off`, or
`lunamill config get telemetry.detail` prints `stages`.
[`lunamill telemetry status`](../../usage/commands.md#lunamill-telemetry-status)
says whether your own machine sends from here.
