# Updating

When a new version of Lunamill is released, a pull request appears in your
repository. You read it and merge it, and nobody installs anything
afterward.

## What happens

Your repository names one exact version of Lunamill, in its
[lock](../reference/glossary.md#lock), `.lunamill/config.lock`, and the two
workflow files. Every `lunamill`
command run there, on any machine and in the cloud, runs that version.

1. Lunamill's update job runs at 01:00, 13:00, and 19:00 UTC. When a newer
   release is out, it opens one pull request.
2. The pull request raises the version, and holds every file the new
   version's [`lunamill sync`](../reference/cli.md#setting-up) writes, so
   the diff shows exactly which instruction changed. Its description links
   the release's notes, which say first anything to do by hand.
3. You read it as carefully as code, and merge it. It never merges itself,
   whatever [`merge.automatic`](../reference/config/merge.md#mergeautomatic)
   allows.
4. The next `lunamill` command anyone runs there downloads that version,
   once:

   ```text
   Downloading Lunamill 0.3.0, which this repository names. This happens once.
   ```

The job needs [builds in the cloud](../cloud/cloud-builds.md), whose token
opens the pull request. A change to a [preset](../reference/glossary.md#preset)
arrives the same way
([When a preset changes](../concepts/presets.md#when-a-preset-changes)).

## Doing it yourself

To update now, or in a repository without builds in the cloud:

```console
$ lunamill update
Lunamill 0.2.0 → 0.3.0
acme/lunamill-config 3f2a91c → 8d04e7b
✓ Wrote 9 files. Commit them on a branch and open a pull request.
```

To see whether you are behind without changing anything, run
`lunamill doctor`:

```text
? Lunamill 0.2.0. 0.3.0 is released: merge its pull request, or run lunamill update
```

## Staying on a version

- **To stay where you are,** close the update's pull request. The job opens
  a new one only for the next release.
- **To go back,** revert the update's pull request.

## Lunamill's files moved in 0.2.0

Lunamill 0.2.0 keeps its own files in `.lunamill/`, not `.claude/`
([Where Lunamill's files are](../concepts/README.md#where-lunamills-files-are)):

| Before 0.2.0                    | From 0.2.0                     |
| ------------------------------- | ------------------------------ |
| `.claude/lunamill.yaml`         | `.lunamill/config.yaml`        |
| `.claude/lunamill.lock`         | `.lunamill/config.lock`        |
| `.claude/lunamill.choices.yaml` | `.lunamill/choices.yaml`       |
| `.claude/lunamill/rules.md`     | `.lunamill/rules.md`           |
| `.claude/change-types.md`       | `.lunamill/change-types.md`    |
| `.claude/approval-policies/`    | `.lunamill/approval-policies/` |

The update's pull request moves them. It also changes the line in your
`CLAUDE.md` that imports the rules, and any path in your config that names
an approval policy. A preset's `run:` line that names
`.claude/approval-policies/` still works.

**A check that names its own folder isn't changed.** If a check of yours,
or a preset's, reads a file by a path such as
`.claude/approval-policies/licenses/allowed.json`, change it before you
merge the update to read the file beside the check, which works in both
layouts:

```ts
readFileSync(new URL("allowed.json", import.meta.url), "utf8");
```

The [poller](../reference/glossary.md#poller) and the `lunamill` command on
each machine don't move with it, so you update both by hand:

```mermaid
flowchart TD
  release["Lunamill 0.2.0 is released"] --> poller(["You check for a poller"])
  poller -- "There is one" --> raise(["You raise the poller to 0.2.0"])
  poller -- "There is none" --> merge(["You merge the update's pull request"])
  raise --> merge
  merge --> install(["You install Lunamill again on each machine"])
  class poller,raise,merge,install yours
  classDef yours fill:#1d4ed8,color:#fff,stroke:#1d4ed8
```

| Step                   | What it gives you                                   | Where                                                           |
| ---------------------- | --------------------------------------------------- | --------------------------------------------------------------- |
| Raise the poller       | Builds keep starting from the board after the merge | Below, and [Hosting the poller](../cloud/hosting-the-poller.md) |
| Merge the update       | The files in `.lunamill/`                           | [What happens](#what-happens)                                   |
| Install Lunamill again | A `lunamill` command that finds the files           | Below                                                           |

**Raise the poller first.** A 0.2.0 poller reads a repository before
and after the move. An older one looks only in `.claude/`, and what it does
after the move depends on which poller it is:

- **Your organization's poller** runs when your organization's
  `lunamill-config` repository has `.github/workflows/lunamill-poller.yml`.
  The `poller.yml@v` line in that file names its version. An older one
  keeps starting builds from the board, even where your repository sets
  [`builds.trigger`](../reference/config/builds.md#builds) to `manual`. Merge the pull request
  that raises `lunamill-poller.yml` to 0.2.0, which the poller's own
  update job opens.
- **A poller you host,** where `builds.trigger` is `own-server`, runs the
  image its tag names. An older one stops starting builds for the
  repository, and its log says
  `not polling: no .claude/lunamill.lock on main yet`. Run the 0.2.0
  image ([Hosting the poller](../cloud/hosting-the-poller.md)).

Where `builds.trigger` is `manual`, or `github-action` with no
`lunamill-poller.yml` in your organization, there is no poller to raise.

**Then install Lunamill again on each machine** that works in the
repository ([Update it](../get-started/install.md#update-it)).

## When something goes wrong

| What you see                                                                                                          | What to do                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The update's pull request conflicts with your default branch                                                          | Close it, and run `lunamill update` on a new branch                                                                                                                                                                                                         |
| The update's pull request can't merge, and your code host says its commits must have verified signatures              | Close it, run `lunamill update` on a new branch, and commit with your own signature. On a personal account, turn on [Signed commits on Lunamill's updates](../integrations/github.md#signed-commits-on-lunamills-updates) too, so the next update is signed |
| CI fails with "of Lunamill's files don't match the config"                                                            | Run `lunamill sync` and commit the result. Never edit a `lunamill-...` file                                                                                                                                                                                 |
| A command stops with `.lunamill/config.lock is from an earlier version of lunamill`                                   | Run `lunamill sync` and commit the result                                                                                                                                                                                                                   |
| A command stops with `This repository names Lunamill 0.3.0, and it could not be downloaded`                           | Run it again later, or, when it ends `npm error`, [install again](../get-started/install.md#a-command-says-it-could-not-download-a-version)                                                                                                                 |
| A command stops with `which is not released`, or `from before Lunamill shipped as one file`                           | Run `lunamill update`                                                                                                                                                                                                                                       |
| A command stops with `.lunamill/config.lock names Lunamill ..., which is not a release`                               | Run `lunamill update`                                                                                                                                                                                                                                       |
| A command stops with `.claude/lunamill.lock is missing. Run: lunamill sync`, printed by a `lunamill` older than 0.2.0 | [Install Lunamill again](../get-started/install.md#update-it). The sync fails too, until you do                                                                                                                                                             |

To change what Lunamill does in your repository, use your own `CLAUDE.md`,
the [`rules`](../reference/config/rules.md#rules) config, or a
[plugin](../concepts/plugins.md), since an update overwrites its files.
