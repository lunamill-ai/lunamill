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

It raises Lunamill to its newest release and each preset to its newest
commit. To see whether you are behind without changing anything, run
`lunamill doctor`:

```text
? Lunamill 0.2.0. 0.3.0 is released: merge its pull request, or run lunamill update
```

## Staying on a version

- **To stay where you are,** close the update's pull request. The job opens
  a new one only for the next release.
- **To go back,** revert the update's pull request. The version and the
  files go back together.

## Lunamill's files moved in 0.2.0

Updating from a version before 0.2.0 moves Lunamill's own files from
`.claude/` to `.lunamill/`
([Where Lunamill's files are](../concepts/README.md#where-lunamills-files-are)),
and the pull request lists each one. Around that one update, do three
things by hand:

1. **Before you merge it, raise the poller to 0.2.0 or later,** if you have
   one: merge the pull request that raises `lunamill-poller.yml` in your
   organization's `lunamill-config`, or run the newer image of
   [a poller you host](../cloud/hosting-the-poller.md). A schedule in the
   repository's own `lunamill.yml` moves with the update.
2. **In the update's pull request, fix any check, yours or a preset's,
   that names its own folder,** such as
   `.claude/approval-policies/licenses/allowed.json`.
   Read the file beside the check, which works in both layouts:

   ```ts
   readFileSync(new URL("allowed.json", import.meta.url), "utf8");
   ```

3. **After you merge it, [install Lunamill again](../get-started/install.md#update-it)**
   on each machine. An older `lunamill` can't find the lock.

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
