# Design

## Where it goes

- **`combine` in `src/preset.mts`** decides what applies. It already holds each value's layer in `sources` and `setBy`. `none` and `[]` for lists that add up are handled in `values` and `plugins`, before the layers join. `addForFolders` runs after `combine`'s blocks, so it skips a setting whose own line is `none`.
- **One table of what goes with what**, beside `combine`: the deciding key and values, and the keys or plugins that go. A dropped value is deleted from `raw` and its `sources`, and stays in `overridden`, as a replaced value does.
- **"Applies over"** means a later layer, or the preset `.lunamill/choices.yaml` chose for the deciding key. Values from the deciding layer itself never drop, so its own contradiction reaches `parseSettings` and is refused as today. An earlier preset's `none` drops nothing of a later preset's.
- **`parseSettings` in `src/config.mts`** reads `none` for each setting in lines 7, 8, and 16 to 19, since the lock is parsed by it too. `settings.schema.json` accepts the same.
- **The poller comparison** goes in `resolveFiles` after `withPoller`, not in `parseSettings` or `fromLock`: a repository with such a line keeps working from its lock, and is told at its next sync. It throws one `SettingsError` holding every line, as `refuseMoved` does.
- **What the poller reads** comes from the first pin with `poller: true` (`pollerOf`). A pin whose name has no folder holds it in `settings`. For one with a folder, `pinAt` in `src/preset-fetch.mts` reads the root `lunamill-preset.yaml` of the same checkout, through `onceSettings`, and stores it. `readLock` and `pinLines` read and write it. When a root preset of the same repository is pinned too, use its settings.
- **`src/explain.mts`** prints line 21 and 22's marks. Today's comments stay for settings nobody set.

## Contracts

- Lock, under a preset in a folder only: `poller-reads: { board, ready, label, max-per-hour, poll-minutes }`. `board` and `ready` are left out when the root preset has none, and are then not compared. `max-per-hour` defaults to 20, `poll-minutes` to 5, and the label to `lunamill`.
- `presetDiffers` compares what the poller reads too, so a change to the root preset's board offers an update to a repository that follows only a folder. `pinFaults` passes a new pin with no `poller-reads`, as an earlier release writes it.
- `triggerInEffect` in `src/poller.mts` needs no change: with no trigger in the repository's own file, it reads the lock, which holds `manual`.
- `used` in `src/poller.mts` needs no change: it already leaves out `poll-minutes`, so a hosted poller, one of an earlier release included, reads the new lock. What stops line 25 today is `lunamill sync`, which refuses to write that lock.

## States

| The trigger in effect                                            | A poller-owned key differs | Result             |
| ---------------------------------------------------------------- | -------------------------- | ------------------ |
| `github-action`, and a pinned preset's repository holds a poller | Yes                        | Refused, line 12   |
| `github-action`, and none does                                   | Yes                        | Accepted, as today |
| `own-server` or `manual`                                         | Yes                        | Accepted           |

## Edge cases

- `tickets.board: none` with `builds.trigger: github-action`, both in the repository's own file: line 12 refuses it, with `is none`. `tickets.columns.ready: none` with the same is refused by today's `no column shows ready` message, which comes first.
- `site: null` and `commands:` with every line under it commented out both read as blank. Line 10 applies only when a preset sets something there, so an empty block with no preset stays accepted.
- `[none, repo.packagist.org]` is refused as today: `cloud.allowed-hosts[0]: must be a host name`.
- `plugins.test.reviewers: []` runs none today with no preset. It now does with one too.
- `off: true` on a plugin that line 4 or 5 drops is accepted, not refused as `no preset names it`.

## Risks and rollback

- A repository that has a line the poller never reads fails its next sync, or its next update. The line says what to do.
- A repository with `cloud.allowed-hosts: []` or `reviewers: []` over a preset loses the preset's values, which it kept until now.

## Dependencies

None. #212 waits on this.
