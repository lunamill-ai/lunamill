# Config

Everything Lunamill does in your repository is set in one file,
`.lunamill/config.yaml`, which
[`lunamill init`](../../get-started/where-to-start.md) writes. Start with
[the keys most repositories change](#the-keys-most-repositories-change),
and look up the rest under [Every key](#every-key).

## The shortest file

```yaml
version: 1
repository: your-name/your-repo
code-host:
  branch-name: "{ticket}"
commands:
  gate:
    - npm test
```

`lunamill init` writes all of it. With `"{ticket}"`, ticket 12 is built
on a branch named `12`. Without
[`commands.gate`](commands.md#commandsgate), Lunamill still
[refines](../../workflow/refine.md) tickets, but a
[session](../glossary.md#session) can't build one.

**With a board,** `lunamill init` also writes its number and which of its
columns shows each of the six
[states](../../workflow/board.md#the-six-states), from the board you
choose. You write them yourself only when you set the file up by hand:

```yaml
tickets:
  board: 1
  columns:
    backlog: Backlog
    refining: In refinement
    ready: Ready
    building: In progress
    review: In review
    done: Done
```

[`tickets.columns`](tickets.md#ticketscolumns) says what to write for a
state your board has no column for.

## The keys most repositories change

| What you want to set                     | The key                                                       |
| ---------------------------------------- | ------------------------------------------------------------- |
| Your tests, linter, and type check       | [`commands.gate`](commands.md#commandsgate)                   |
| Quick checks before every commit         | [`commands.before-commit`](commands.md#commandsbefore-commit) |
| Your board                               | [`tickets.board`](tickets.md#tickets)                         |
| What may merge without you, such as docs | [`merge.automatic.allow`](merge.md#mergeautomatic)            |
| A reviewer of your own for certain files | [`plugins.build.reviewers`](plugins.md#pluginsbuild)          |

After any change, run:

```bash
lunamill config check
lunamill sync
```

## How the file works

- **Three keys are required, and a fourth before any build:**
  [`version`](#version), [`repository`](#repository), and
  [`code-host.branch-name`](code-host.md#code-host), then
  [`commands.gate`](commands.md#commandsgate). Every other key has a
  default.
- **Every command reads the lock, not this file.** `lunamill sync`
  combines Lunamill's defaults, your [`presets`](presets.md#presets), and
  this file into `.lunamill/config.lock`, the
  [lock](../glossary.md#lock), which you commit and never edit. After any
  change, `plugins` included, run `lunamill sync`: until you do, every
  command stops and says so, except `lunamill sync`,
  `lunamill config check`, `lunamill doctor`, and `lunamill preset`.
- **File patterns are globs:** `*` within one folder, `**` across
  folders, dot files included.
- **A command is one line of shell,** run with bash from the root.
- **A key that chooses a tool names it with `type`.** When `type` is
  all the block holds, write the name on the same line: `specs: openspec`.
- **Your comments are kept** by every update.

`lunamill config explain` prints the config in effect, each default
marked `# default`. `lunamill doctor` checks them against your real board
and secrets.

For your editor to flag a misspelled key as you type, make this the
file's first line:

```yaml
# $schema: https://raw.githubusercontent.com/lunamill-ai/lunamill/main/settings.schema.json
```

## Every key

**What your repository is.** Only you know these, and every part of
Lunamill reads them.

| Key                         | What it sets                                                  |
| --------------------------- | ------------------------------------------------------------- |
| [`presets`](presets.md)     | The shared config this repository follows                     |
| [`tickets`](tickets.md)     | The ticket system, the board, its columns, fields, and labels |
| [`code-host`](code-host.md) | The code host, how a build names its branch, and its labels   |
| [`specs`](specs.md)         | The spec tool, if any                                         |
| [`commands`](commands.md)   | The commands that check a change                              |
| [`site`](site.md)           | A website's pages, for the website review                     |

**How each part of Lunamill behaves.** Each block is named for the part
it changes.

| Key                         | What it sets                                                                 |
| --------------------------- | ---------------------------------------------------------------------------- |
| [`builds`](builds.md)       | What starts a build from the board                                           |
| [`cloud`](cloud.md)         | Every session in the cloud: where it runs, what it reaches, how long         |
| [`plugins`](plugins.md)     | Your own skills and agents                                                   |
| [`pr-review`](pr-review.md) | The automated review, and how many of its rounds a session answers first     |
| [`merge`](merge.md)         | The pull requests that merge themselves, and the checks a person approves    |
| [`rules`](rules.md)         | Lunamill's rules, tuned for your repository                                  |
| [`telemetry`](telemetry.md) | Whether usage about this repository may be sent to lunamill.ai. Early access |

[Example config files](examples.md) shows three whole files.

### `version`

The layout of this file, not Lunamill's version. Write `1`.

- **Default:** none. `lunamill init` writes it.
- **If it is wrong,** every command that reads the file stops with
  `version: must be 1`.

### `repository`

Your repository, as `owner/name`, such as `harbor-goods/storefront`.

- **Default:** none. `lunamill init` proposes it from your checkout's
  remotes, and asks when they name a fork or more than one repository.
- **If it is wrong,** commands work on another repository's tickets, or
  fail. A command that reads the default branch stops when no remote is
  that repository:

  ```text
  ✗ repository: .lunamill/config.yaml says acme/web, and no remote here is acme/web. origin is dev/web. Add the remote, or change the line and run lunamill sync.
  ```

- **After you rename the repository, change this line.** A run in the
  cloud reads it too, and the "Lunamill files in step" check fails on
  each pull request until you do:

  ```text
  ✗ repository: .lunamill/config.yaml says acme/web, and this pull request is in acme/website. Change the line and run lunamill sync.
  ```
