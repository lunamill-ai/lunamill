# Commands

`lunamill` is the command-line tool, installed once on your machine by
[Install](../get-started/install.md). These are the commands you run;
the ones [skills](glossary.md#skill), [hooks](glossary.md#hook), and
workflows run are in
[Commands run for you](cli-internal.md), and skills are in
[Skills and agents](skills.md).

Output to a terminal is in color: cyan is something to copy, yellow is your
turn, green means it worked, red that it failed, and dim text can be
skipped. Set `NO_COLOR` to turn it off,
or `FORCE_COLOR=1` to keep it through a pipe.

## Setting up

| Command                       | When you run it                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| `lunamill init`               | Once per repository, and again to turn a part on or off. It opens a pull request with what it changed   |
| `lunamill init --preset NAME` | The same, following the [presets](../concepts/presets.md) you name                                      |
| `lunamill init --org ADDRESS` | Once, as an organization's owner, to set up all its repositories, such as `https://github.com/acme`     |
| `lunamill sync`               | After editing `.lunamill/config.yaml`, to write Lunamill's files from it                                |
| `lunamill sync --check`       | To see that Lunamill's files match your config, as CI does                                              |
| `lunamill config check`       | To validate your config, as CI does                                                                     |
| `lunamill board check`        | After pointing [`tickets.board`](config/tickets.md#tickets) at your board, to see how Lunamill reads it |
| `lunamill doctor`             | When something seems off. It checks the config, files, version, secrets, board, and each tool           |

`init` asks in the terminal, with tokens in a masked prompt
([Where to start](../get-started/where-to-start.md)).

`doctor` marks each check ✓ works, ✗ needs fixing, ? worth a look, or - off
on purpose, and exits 1 on a ✗. It gives the day
[the coding agent's token](../integrations/claude-code.md#when-the-claude-tokens-year-is-up)
and, on your personal account,
[the code host's access token](../integrations/github.md#when-the-github-access-token-expires)
stop working. Until the setup's pull request merges, or on a plan with no
branch rules for a private repository, its line on requiring
["Review verdict"](glossary.md#review-verdict) is marked -.

`board check` prints a row for each [state](glossary.md#state) under
[`tickets.columns`](config/tickets.md#ticketscolumns) and each field
under [`tickets.fields`](config/tickets.md#ticketsfields), such as
`✗ review     In review: no such column on the board`. A ✗ exits 1.

| Mark | Words after the state or field     | What to do                                                        |
| ---- | ---------------------------------- | ----------------------------------------------------------------- |
| ✓    | the column's name, or `synced`     | Nothing                                                           |
| -    | `none, shows in Backlog`, or `off` | Nothing: your config says `none`                                  |
| ?    | `skipped: no such field`           | Add the field to the board, or set it to `none`                   |
| ?    | `no state: left alone`             | Name the column under `tickets.columns` if Lunamill should use it |
| ✗    | `no such column on the board`      | Add the column, or fix its name under `tickets.columns`           |

## Every day

| Command                       | When you run it                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| `lunamill status`             | To see each ticket's state and which [session](glossary.md#session) is on it        |
| `lunamill status --watch`     | The same, every 15 seconds                                                          |
| `lunamill build N`            | To build ticket N in the cloud. Prints the run's link                               |
| `lunamill pr watch N`         | To wait until pull request N needs you, and be told why                             |
| `lunamill corrections list N` | To see what a session was [corrected](../workflow/corrections.md) about on ticket N |

For 30 days before either token stops working, `status` ends with a line
that says when.

## Now and then

| Command                   | When you run it                                                                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lunamill config get KEY` | To print one key in effect, such as `tickets.board`                                                                                                |
| `lunamill config explain` | To see every key in effect, defaults included                                                                                                      |
| `lunamill plugins`        | To see each [plugin](glossary.md#plugin) by [role](../concepts/plugins.md#the-roles), or one role's with `plugins ROLE`                            |
| `lunamill site compare`   | To picture a website before and after a change ([Automated website review](../reviews/website-review.md#lunamill-site))                            |
| `lunamill site stop`      | To end the sites `site compare --keep` left running for you to click through                                                                       |
| `lunamill update`         | To raise Lunamill and each preset to their newest now, leaving the files for you to commit ([Updating](../maintain/updating.md#doing-it-yourself)) |
| `lunamill remove`         | To take Lunamill out of a repository ([Removing](../maintain/removing.md))                                                                         |

**One command at another version:** put `LUNAMILL_VERSION` before it, such
as `LUNAMILL_VERSION=0.3.0 lunamill init`, whatever the repository's lock
names ([Which version runs](../get-started/install.md#which-version-runs)).
`lunamill doctor` run this way does not compare Lunamill's files with the
config, since that version writes its own version into them: run it
without the variable to compare them.
Downloaded versions are kept in `$XDG_CACHE_HOME/lunamill/` when that is
set, and in `~/.cache/lunamill/` otherwise.

## Presets

A repository lists each [preset](../concepts/presets.md) it follows under
[`presets`](config/presets.md#presets), such as `acme/lunamill-config`.

| Command                                  | When you run it                                                                                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lunamill preset add NAME [--in FOLDER]` | To follow a preset, or with `--in`, follow it in one folder only. It shows what would change and asks first                                                                           |
| `lunamill preset remove NAME`            | To stop following one, the same way                                                                                                                                                   |
| `lunamill preset choices`                | To see where two presets disagree, and choose one                                                                                                                                     |
| `lunamill preset choose KEY PRESET`      | To record that choice without questions ([Your choices](../concepts/presets.md#your-choices))                                                                                         |
| `lunamill preset check`                  | In a preset's repository, before merging a change. Fails on a key no repository could use, or a poller `cron` line that differs from [`builds.poll-minutes`](config/builds.md#builds) |
| `lunamill preset changes REF`            | To see what the presets' update changed since `REF`, such as `origin/main`                                                                                                            |

Outside a terminal, `add` and `remove` print what would change and stop,
unless given `--yes`.

## Your repository's commands

Skills run these to check and test a change, so no skill names your test
runner. Each runs what your config lists under
[`commands`](config/commands.md#commands) and
[`specs`](config/specs.md#specs)
([Commands for some folders](config/commands.md#commands-for-some-folders)).

| Command                                       | What it does                                                                                                                                                                                                           |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lunamill gate [--dry-run \| --all]`          | Runs the [`commands.gate`](config/commands.md#commandsgate) commands your branch's change sets off, stopping at the first that fails. `--all` runs every one, changed or not. Exits 1 when one fails or no gate is set |
| `lunamill test-one FILE [NAME]`               | Runs [`commands.test-one`](config/commands.md#commandstest-one) on one test file, or one test in it                                                                                                                    |
| `lunamill end-to-end FILE [--times K]`        | Runs [`commands.end-to-end`](config/commands.md#commandsend-to-end) on one spec, K times with `--times`                                                                                                                |
| `lunamill coverage [--dry-run]`               | Runs [`commands.coverage`](config/commands.md#commandscoverage), then prints each changed line no test covers                                                                                                          |
| `lunamill relock [--dry-run \| --all]`        | Runs the [`commands.relock`](config/commands.md#commandsrelock) commands the changed files set off, or every one with `--all`, to rebuild lock files after a conflict                                                  |
| `lunamill before-cloud-session [--dry-run]`   | Runs [`commands.before-cloud-session`](config/commands.md#commandsbefore-cloud-session), as a [cloud build](glossary.md#build) does first                                                                              |
| `lunamill specs list`                         | Prints each spec your [spec tool](glossary.md#spec-tool) keeps, with its file                                                                                                                                          |
| `lunamill specs new N`                        | Starts ticket N's spec and prints each file to write                                                                                                                                                                   |
| `lunamill specs check`                        | Runs [`specs.check`](config/specs.md#specscheck)                                                                                                                                                                       |
| `lunamill specs finish N`                     | Folds ticket N's spec into your specs, committing nothing                                                                                                                                                              |
| `lunamill default-branch`                     | Prints your [default branch](glossary.md#default-branch), which nothing assumes is `main`                                                                                                                              |
| `lunamill approval-policies check [--pull N]` | Runs your [approval policies](../reviews/approval-policies.md) on your branch, or pull request N, and posts nothing                                                                                                    |

With [`specs: none`](config/specs.md#specs), each `lunamill specs`
command prints
`- No spec tool (specs: none): each ticket holds its own spec.` and exits 0. A build runs `new` and `finish` for you. Wherever a command here takes
`--dry-run`, it lists what would run, and why, without running it.

`lunamill default-branch` asks the workflow run, then your remote's `HEAD`,
then the code host. When none answers, it exits 1 with the fix, and
`lunamill sync` stops the same way:

```text
Could not tell the default branch. Run: git remote set-head origin --auto
```

After renaming your default branch, run that `git remote` command in each
checkout, then `lunamill sync`.

## Exit codes

- `0`: done.
- `2`: no such command, a [guard](glossary.md#guard) blocked a call, or one of
  [your repository's commands](#your-repositorys-commands) got an argument
  it doesn't know.
- `3`: [`pr wait-checks`](cli-internal.md#pull-requests) saw a check fail.
- Any other non-zero: it couldn't, and says why on standard error, as
  whenever it can't reach the code host or the ticket system.
