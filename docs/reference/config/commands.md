# `commands`

Your project's own commands: how a [session](../glossary.md#session) checks a change, runs one
test, and so on. Lunamill's skills run `lunamill gate`,
`lunamill test-one`, and the like, which run what you write here.
[Your commands](../../get-started/commands.md) sets them up for five
languages.

```yaml
commands:
  before-cloud-session:
    - npx playwright install --with-deps chromium
  before-commit:
    - npm run -s format:check
    - npx tsc --noEmit
  gate:
    - npm run check
  test-one: npx vitest run $FILE -t "$NAME"
  end-to-end: npx playwright test $FILE
  coverage:
    run: npm run coverage
    report: coverage/lcov.info
  relock: npm install
```

| Key                    | When it runs                                        | Default                    |
| ---------------------- | --------------------------------------------------- | -------------------------- |
| `before-cloud-session` | Before a session in the cloud starts work           | none                       |
| `before-commit`        | Before every commit a session on your machine makes | none                       |
| `gate`                 | Before a session calls a task done                  | none, and a build needs it |
| `test-one`             | When a session runs one test alone                  | none                       |
| `end-to-end`           | When a session runs one end-to-end test file alone  | none                       |
| `coverage`             | When a session checks that new lines are tested     | none                       |
| `relock`               | After a conflict in your lock file                  | `npm install`              |

`none` turns any of them off, such as one a
[preset](../../concepts/presets.md#turning-a-setting-off) sets.

A list runs in order and stops at the first command that fails. In a
monorepo, a command can run in each package's folder, only when that
package changes: see [Commands for some folders](#commands-for-some-folders).

## Commands for some folders

Any command under `commands` can be an item, with `run` for the command,
that says where it runs and which changed files set it off. A plain
command is one written as text, like the first below:

```yaml
commands:
  gate:
    - npm run -s format:check
    - run: npm test
      in: packages/*
      files: [./**, packages/shared/**, package.json, package-lock.json]
    - run: poetry run pytest -q
      in: services/*
```

| You write             | Where it runs | What sets it off                    |
| --------------------- | ------------- | ----------------------------------- |
| A plain command       | The root      | Every change                        |
| `in` only             | That folder   | A change to a file inside it        |
| `files` only          | The root      | A change to a file matching `files` |
| Both `in` and `files` | That folder   | A change to a file matching `files` |

- **`in`** is a folder, or a list. `packages/*` is each folder directly
  under `packages/`, run in name order; `*` only as a whole last name.
- **`files` replaces the folder,** so keep `./**` in it when the folder's
  own changes should still run it.
- **`./` is the item's own folder.** Any other path starts at the root,
  but one the command is given, such as `$FILE`, starts at its folder.
- **`$BASE`** is the commit your branch started from, for a tool such as
  Nx that finds what changed itself. In a shallow clone it is empty, every
  command runs, and `lunamill gate` prints how to fetch it.
- **A changed file nothing covers runs every command,** and so does a
  change to `.lunamill/config.yaml`, `.lunamill/config.lock`, or
  `.lunamill/choices.yaml`. A file is covered by an item's `files`,
  its folder, or [`commands.ignore`](#commandsignore). This holds for
  `gate`, `before-commit`, `relock`, and [`site`](site.md#site).
- **A failure in one folder** doesn't stop the item's other folders.
- **`lunamill config check`** warns on every file nothing covers, and on
  a pattern that matches nothing.

[A monorepo](../../get-started/monorepo.md) walks through setting one up.

## `commands.ignore`

The files no check needs, such as docs, as patterns from the root. A
change to one runs only your plain commands.

```yaml
commands:
  ignore:
    - .github/**
    - docs/**
```

- **Default:** none.
- **It wins over `files`,** even an item's `./**`.

## `commands.before-cloud-session`

Installs what a session in the cloud will need, before it starts. It runs
in `home/`, a checkout of your default branch, where the session starts;
the session's branch is checked out beside it, in `work/`
([What a cloud run is](../../security/cloud-runs.md#what-a-cloud-run-is)).

```yaml
commands:
  before-cloud-session:
    - npx playwright install --with-deps chromium
```

- **Default:** none. With a `package-lock.json` at the root, `npm ci` has
  already run, and `node_modules` is copied into `work/`.
- **The session installs its branch's other dependencies itself,** so
  list their registry under
  [`cloud.allowed-hosts`](cloud.md#cloudallowed-hosts).
- **A package the code host serves,** as it serves most of Composer's
  ([GitHub](../../integrations/github.md#limits-that-come-from-github)),
  can't reach a session. Run `composer install` here, and add a line to
  your `CLAUDE.md` such as: "In a session in the cloud, first copy the
  installed packages into your branch with `cp -R vendor ../work/`."
- **If one fails,** the run stops, and its log shows the output.
- **To see what it would run,** without running it, run
  `lunamill before-cloud-session --dry-run`.
- **It runs as your default branch has it,** so a change takes effect
  once merged. An item with `in` runs in each folder, and takes no
  `files`.

## `commands.before-commit`

Quick checks before every commit a session on your machine makes. One
that fails blocks the commit, and the session sees why.

```yaml
commands:
  before-commit:
    - npm run -s format:check
    - npx tsc --noEmit
```

- **Keep them to a few seconds.** Your tests belong in the gate.
- **They don't run in the cloud,** so put a check every build must pass
  in [`commands.gate`](#commandsgate) too.

## `commands.gate`

The [gate](../glossary.md#gate): the checks a change must pass before a session calls it done: what your
CI runs, minus anything too slow to wait for. `lunamill gate` runs them in
order and stops at the first failure.

```yaml
commands:
  gate:
    - npm run check
```

- **Default:** none. Without it, `lunamill gate` fails with
  `commands.gate is not set`, and a build stops there.
- **Leave out** anything that changes files, such as `prettier --write`,
  a suite that takes many minutes, and anything that deploys.
- **On a failure,** it prints `✗ The gate failed on:` and the command.
- **`lunamill gate --dry-run`** lists which commands would run and why.

**It worked when** `lunamill gate --all` on a clean checkout ends with
`✓ Every gate command passed.`

## `commands.test-one`

Runs one test file, or one test in it, with `$FILE` and `$NAME` set. A
session uses it to watch a new test fail. With only a file, `$NAME` is
empty, so the command should run the whole file:

```yaml
commands:
  test-one: vendor/bin/phpunit $FILE ${NAME:+--filter "$NAME"}
```

- **Default:** none, and a session finds its own way.
- **In a monorepo,** write a list of items. The first whose folder holds
  FILE runs, so put a plain command last.

## `commands.end-to-end`

Runs one end-to-end test file, with `$FILE` set.
`lunamill end-to-end FILE --times 10` runs it ten times and stops at the
first failure, as a build does with each new end-to-end test.

```yaml
commands:
  end-to-end: npx playwright test $FILE
```

- **It makes `lunamill-e2e-reviewer` available.** List it under
  [`plugins.test.reviewers`](plugins.md#pluginstest).
- **In a monorepo,** a list, as for [`commands.test-one`](#commandstest-one).

## `commands.coverage`

Measures test coverage. `lunamill coverage` runs it and prints the lines
your branch changed that no test covers.

```yaml
commands:
  coverage:
    run: npm run coverage
    report: coverage/lcov.info
```

- **Default:** none, and a session doesn't check coverage.
- **Write both `run` and `report`,** the lcov file, or neither.
- **In a monorepo,** a list, each item with `in` and a `report` such as
  `./coverage/lcov.info`.

## `commands.relock`

Rebuilds your lock file. When it conflicts with the default branch, a
session takes the default branch's copy and runs `lunamill relock`.

```yaml
commands:
  relock: composer update --lock
```

- **Default:** `npm install`, which also suits npm, pnpm, and Yarn
  workspaces, with one lock file at the root.
- **A second lock file,** or another generated file, needs a
  [resolver](plugins.md#pluginsconflicts).
- **With a lock file in each package,** write an item set off by each
  one and its manifest:

  ```yaml
  commands:
    relock:
      - run: poetry lock --no-update
        in: services/*
        files: [./pyproject.toml, ./poetry.lock]
  ```
