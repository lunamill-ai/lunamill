# `plugins`

Your own skills and agents, each doing a job, a **role**, in place of
Lunamill's or beside it. Roles are grouped by the part of the work:
`refine`, `build`, `test`, and `conflicts`.

```yaml
plugins:
  build:
    reviewers:
      - agent: migration-reviewer # .claude/agents/migration-reviewer.md
        files:
          - db/migrations/**
```

Every role is optional, and one left out never turns a step off. A
reviewer is an agent; every other role takes a skill.
[Plugins](../../concepts/plugins.md) says what each role is handed and
gives back.

| Role                  | Each one is | How many | When it is used                                              | If you list none                                                                                       |
| --------------------- | ----------- | -------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `refine.refiner`      | A skill     | One      | Whenever a ticket is refined                                 | `lunamill-refine`                                                                                      |
| `refine.mockups`      | A skill     | One      | When a decision changes how something looks                  | `lunamill-design` with [`site`](site.md#site) set, and otherwise words                                 |
| `build.builders`      | A skill     | A list   | For a ticket with one of its `labels`, at least one required | Lunamill's own build                                                                                   |
| `build.reviewers`     | An agent    | A list   | When a change touches its `files`, at least one required     | Only Lunamill's reviewers                                                                              |
| `test.prover`         | A skill     | One      | When a new test needs proof it can fail                      | `lunamill-mutate`                                                                                      |
| `test.reviewers`      | An agent    | A list   | When a change touches tests, or only its `files` when given  | `lunamill-test-reviewer`                                                                               |
| `conflicts.resolvers` | A skill     | A list   | When a conflict is in its `files`, at least one required     | The session merges by hand, and [`commands.relock`](commands.md#commandsrelock) rebuilds the lock file |

A skill lives at `.claude/skills/NAME/SKILL.md` and an agent at
`.claude/agents/NAME.md`
([Claude Code](../../integrations/claude-code.md#skills-in-claude-code)).

- **`lunamill plugins`** lists every plugin in use, Lunamill's included.
- **To leave out one a [preset](presets.md#presets) adds,**
  name it with
  [`off: true`](../../concepts/presets.md#turning-a-setting-off). `none`
  in place of a list runs none of them, and `mockups: none` turns off a
  preset's.

- **`lunamill config check`** stops on an agent where a skill belongs or
  the other way round, a missing `files` or `labels`, one where the role
  takes none, a file that doesn't exist and no preset ships, and
  `off: true` for a plugin no preset names.

## `plugins.refine`

Each takes one plugin, so it is a block, not a list:

```yaml
plugins:
  refine:
    refiner:
      skill: acme-refine # .claude/skills/acme-refine/SKILL.md
    mockups:
      skill: design-mockups
```

## `plugins.build`

- **`builders`** build any ticket with one of their `labels`. When two
  share a label, the first listed builds it.
- **`reviewers`** are asked to read a change that touches their `files`.
  Each then decides from its own description whether it applies
  ([how to write one](../../concepts/plugins.md#reviewer)), and one that
  doesn't gets a line in the pull request saying why.

```yaml
plugins:
  build:
    builders:
      - skill: add-endpoint
        labels:
          - new-endpoint
    reviewers:
      - agent: migration-reviewer
        files:
          - db/migrations/**
```

## `plugins.test`

- **`prover`** replaces `lunamill-mutate`.
- **`reviewers`** read new and changed tests. This list
  [replaces the default](../../concepts/plugins.md#test-reviewer), and
  `reviewers: none` runs none. `lunamill-e2e-reviewer` needs
  [`commands.end-to-end`](commands.md#commandsend-to-end).

```yaml
plugins:
  test:
    prover:
      skill: acme-mutation
    reviewers:
      - agent: lunamill-test-reviewer
      - agent: lunamill-e2e-reviewer
        files:
          - e2e/**
```

## `plugins.conflicts`

`resolvers` rebuild a file after a conflict rather than merge it, such as
a generated API client. When two match one file, the first listed
rebuilds it.

```yaml
plugins:
  conflicts:
    resolvers:
      - skill: regenerate-api-client
        files:
          - src/generated/**
```
