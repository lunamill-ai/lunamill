# `builds`

What starts a build when you approve a ticket.

```yaml
builds:
  trigger: own-server
```

| Key            | What it sets                                          | Choices                                 | Default  |
| -------------- | ----------------------------------------------------- | --------------------------------------- | -------- |
| `trigger`      | What notices you moved a ticket to Ready on the board | `manual`, `own-server`, `github-action` | `manual` |
| `poll-minutes` | With `github-action`, how often it checks the board   | 5, 10, 15, 30, or 60                    | 5        |
| `max-per-hour` | How many builds the poller starts in any one hour     | A whole number, 1 or more               | 20       |

[Builds that start from the board](../../cloud/builds-from-the-board.md#turn-it-on)
says what each trigger does. `own-server` and `github-action` need
[builds in the cloud](../../cloud/cloud-builds.md) set up first.

With `own-server`, a repository that follows its organization's
[preset](../../concepts/presets.md) is served by the poller the
organization hosts. Any other needs
[one of its own](../../cloud/hosting-the-poller.md#for-one-repository).

The trigger is `github-action`, singular; the
[runner](cloud.md#cloud) is `github-actions`, plural.

**It worked when** a ticket you move to Ready shows as In progress within
a few minutes. If not, `lunamill status` marks it "not started", after 5
minutes with `own-server`
([When the schedule fails](../../cloud/builds-from-the-board.md#when-the-schedule-fails)).

`lunamill config check` stops on `poll-minutes` without `github-action`,
on any value outside the table's choices, and on
[a line your organization's poller never reads](../../concepts/presets.md#when-sync-says-the-poller-reads-something-else).
