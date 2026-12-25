# `telemetry`

_Early access: app.lunamill.ai is invite-only for now._

Whether Lunamill may send usage about this repository to lunamill.ai:
counts and costs of its builds, never code or ticket text
([What is sent](../../usage/what-is-sent.md) lists every field). Turn it
off, and none is sent by anyone who works in the repository, by its builds
in the cloud, or by its
[Report job](../../usage/cloud-builds.md#the-report-job).

In `.lunamill/config.yaml`:

```yaml
telemetry: false
```

Then run `lunamill sync` and commit `.lunamill/config.lock` with it.
Commands read the setting from the [lock](../glossary.md#lock), so it
takes effect on each machine once that commit is checked out there, and
in each [cloud run](../glossary.md#cloud-run) after it merges.

- **Default:** `true`, which only allows sending. A machine sends only
  after someone on it runs `lunamill login`, and a cloud run only once the
  repository or its organization has the `LUNAMILL_TELEMETRY_TOKEN` secret
  ([Turn it on](../../usage/cloud-builds.md#turn-it-on)).
- **`false` stops it for this repository alone.** The other repositories
  on a signed-in machine still send. A ticket of this repository that is
  built in another one is still named in that one's usage, by this
  repository's name and the ticket's number.
- **What a session does while it is `false` is never sent,** also after
  you set `true` again. Usage from before, still waiting on a machine,
  does go.
- **In a [preset](presets.md#presets),** `telemetry: false` turns it off
  for every repository that uses the preset. A repository that writes
  `telemetry: true` turns it back on for itself, and
  `lunamill config explain` shows it with `# over` and the preset's name.
- **Each person can still turn it off for themselves** with
  `DO_NOT_TRACK=1` or `LUNAMILL_TELEMETRY=off` in their environment,
  whatever the repository says.
- **Write `false`, not `off`.** `telemetry: off` fails
  `lunamill config check`.
- **`telemetry: false` is short for `enabled: false` in a block,** which
  also holds [`telemetry.detail`](#telemetrydetail):

  ```yaml
  telemetry:
    enabled: false
  ```

`lunamill config get telemetry` prints `on` or `off`. To see whether this
machine sends from here, run `lunamill telemetry status` in the
repository:

```console
$ lunamill telemetry status
Off: telemetry is false in this repository's config.
Waiting to send: 0 events.
```

Its first line starts `On:` when this machine sends. Otherwise it starts
`Off:` and
[says what turns it off](../../usage/commands.md#lunamill-telemetry-status).

## `telemetry.detail`

Whether the skills and agents that ran in each stage of a ticket's work,
such as refining it or building it, are sent too. To send what each stage
cost, with no skill or agent named:

```yaml
telemetry:
  detail: stages
```

Then run `lunamill sync` and commit the lock, as for `telemetry: false`.

- **Default:** `skills`, which sends each skill and agent that ran in a
  stage, with its cost and when it ran
  ([Skills and agents](../../usage/what-is-sent.md#skills-and-agents)).
  [Which names are sent](../../usage/what-is-sent.md#which-names-are-sent)
  lists whose names go, plugins from a private marketplace your repository
  adds included.
- **`stages`** still sends each request to a model, with its tokens and its
  cost, but not which skill or agent made it, or that one ran. Use it when
  the names of your own skills, agents, or plugins say something you keep
  private, such as a client's name.
- **It doesn't turn sending on.** If a preset turns telemetry off and
  your repository sets only `detail`, telemetry stays off.
- **It applies from then on.** What was already sent, from a machine or a
  cloud run, keeps its names until [it is
  deleted](../../usage/dashboard.md#delete-what-was-sent). What a session does
  while it is `stages` is never sent with its names, also after you set
  `skills` again.

`lunamill config get telemetry.detail` prints `skills` or `stages`.
