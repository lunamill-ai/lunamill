# Plugins

A plugin is one of your own skills or agents that Lunamill calls at a step
of the workflow: when a ticket is refined, built, tested, or reviewed, or a
conflict resolved. You write it the way your coding agent expects, and
name it in your config.

```yaml
plugins:
  build:
    reviewers:
      - agent: migration-reviewer
        files:
          - db/migrations/**
```

Write the skill or agent where your coding agent reads them
([on Claude Code](../integrations/claude-code.md#skills-in-claude-code)).
Lunamill never copies over it, and an update never touches it.

## The roles

A role is a job your skill or agent can take on. Each is optional, and
leaving one out never turns a step off: Lunamill's own does the work.
[`plugins`](../reference/config/plugins.md#plugins) has the shape of each
key.

| Role            | Config key                                                                       | What it does                                    | What does it without one                   |
| --------------- | -------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------ |
| `refiner`       | [`plugins.refine.refiner`](../reference/config/plugins.md#pluginsrefine)         | Refines a ticket, in place of `lunamill-refine` | `lunamill-refine`                          |
| `mockups`       | [`plugins.refine.mockups`](../reference/config/plugins.md#pluginsrefine)         | Makes pictures for a decision about the look    | `lunamill-design` on a website, else words |
| `builder`       | [`plugins.build.builders`](../reference/config/plugins.md#pluginsbuild)          | Builds a ticket that carries one of its labels  | The built-in build                         |
| `reviewer`      | [`plugins.build.reviewers`](../reference/config/plugins.md#pluginsbuild)         | Reads a finished change that touches its files  | No reviewers of your own                   |
| `prover`        | [`plugins.test.prover`](../reference/config/plugins.md#pluginstest)              | Proves a new test can fail                      | `lunamill-mutate`                          |
| `test-reviewer` | [`plugins.test.reviewers`](../reference/config/plugins.md#pluginstest)           | Reads new and changed tests                     | `lunamill-test-reviewer`                   |
| `resolver`      | [`plugins.conflicts.resolvers`](../reference/config/plugins.md#pluginsconflicts) | Rebuilds its files after a merge conflict       | A merge by hand                            |

The two reviewer roles, `reviewer` and `test-reviewer`, take agents,
which read and change nothing. Every other role takes a skill, which the
session follows itself.

## Refining

### `refiner`

```yaml
plugins:
  refine:
    refiner:
      skill: acme-refine
```

| Step        | What happens                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Called**  | By `lunamill-refine`, before it does anything, and by `lunamill-build` on a ticket with no criteria yet, or one you approved while its questions waited |
| **Handed**  | The ticket's key, and for a ticket approved while it waited, the words below                                                                            |
| **Returns** | A ticket a build can start from, with everything listed below                                                                                           |
| **Then**    | The ticket waits for your approval                                                                                                                      |

**Approved while waiting** is a ticket you approved while its questions
were still open on it. `lunamill-build` then hands your refiner the words
"approved while waiting: fold the approvers' replies into the body, post no
marker": write the replies of anyone who can write to the repository into
the ticket's body, and post none of the markers below.

**What a refiner must deliver,** since the board and the build read it:

- **The three markers,** the status comments the board reads:
  `lunamill ticket refining N` when it starts,
  `lunamill ticket waiting N` when it has asked you something, and
  `lunamill ticket refined N` when the ticket is ready for approval.
- **The `spec` label, decided,** with `lunamill ticket label N --add spec`
  for a change your users will see that isn't small. It never removes it.
- **Each blocker,** recorded with `lunamill ticket block N --by M`.
- **The body,** written with `lunamill ticket edit`, your text first, then
  `## Decisions` and `## Acceptance criteria`, or, with `spec`,
  `## Decisions`, `## Spec`, and `## For the builder` with `### Design` and
  `### Tasks`.
- **A `## Threats` section** when the ticket names a credential the
  repository doesn't have, or write access for a workflow
  ([Refine a ticket](../workflow/refine.md#lunamill-refine)).

`lunamill ticket refined N` refuses a body missing a section, and names
it, such as `missing: ### Tasks under ## For the builder`. Have your
refiner launch `lunamill-ticket-readiness`, which reads the result cold,
as `lunamill-refine` does. The surest start is a copy of `lunamill-refine`
under your own name.

**To add questions, not replace the refiner,** write them under "Refining:
this repository" in `CLAUDE.md`, which the refining session reads.

### `mockups`

```yaml
plugins:
  refine:
    mockups:
      skill: design-mockups
```

| Step        | What happens                                                                   |
| ----------- | ------------------------------------------------------------------------------ |
| **Called**  | By the refiner, when one of the decisions it would bring you is about the look |
| **Handed**  | The ticket and the decision                                                    |
| **Returns** | Pictures of each option, with one recommended                                  |
| **Then**    | You choose, and the choice goes into the ticket                                |

With [`site`](../reference/config/site.md#site) set, Lunamill's own
`lunamill-design` does this unless you name your own.

## Building

### `builder`

```yaml
plugins:
  build:
    builders:
      - skill: add-endpoint
        labels:
          - new-endpoint
```

| Step        | What happens                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------- |
| **Called**  | By `lunamill-build`, in place of its own build step, for a ticket with one of its `labels`      |
| **Handed**  | The ticket, already claimed, on its branch                                                      |
| **Returns** | The change, and a report for the pull request                                                   |
| **Then**    | `lunamill-build` carries on: the test reviewers, your reviewers, the gate, and the pull request |

**Reviewers still run after a builder,** except one the builder's report
shows it already ran. Good candidates are work your project always does
the same way, such as a new API endpoint with its route, handler, schema,
and docs.

### `reviewer`

| Step        | What happens                                                                                   |
| ----------- | ---------------------------------------------------------------------------------------------- |
| **Called**  | By `lunamill-build`, before the pull request opens, when the change touches one of its `files` |
| **Handed**  | The branch, and which files changed                                                            |
| **Returns** | Findings, each with where it is and why it matters                                             |
| **Then**    | The session fixes what holds up, and the pull request says what each reviewer found            |

`files` says when a reviewer could matter; its description says when it
does. Write the description as a condition, such as "Use when a change
adds or alters a migration's SQL", and a session skips it where it
doesn't apply, with a line in the pull request:

```text
migration-reviewer: skipped, only a comment changed.
```

## Testing

### `prover`

```yaml
plugins:
  test:
    prover:
      skill: acme-mutation
```

| Step        | What happens                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------- |
| **Called**  | By `lunamill-build` and `lunamill-address-review`, for a new test nobody saw fail before the change |
| **Handed**  | The new or changed tests                                                                            |
| **Returns** | For each test, what made it fail, with the code put back                                            |
| **Then**    | The pull request records each proof                                                                 |

**What a prover must report,** for each new or changed test: its red run
before the change, or the one mutation of the code that turned it red. The
role can't be set to nothing.

### `test-reviewer`

```yaml
plugins:
  test:
    reviewers:
      - agent: lunamill-test-reviewer
      - agent: lunamill-e2e-reviewer
        files:
          - e2e/**
```

| Step        | What happens                                                                          |
| ----------- | ------------------------------------------------------------------------------------- |
| **Called**  | By `lunamill-build`, once the tests are proved, when the change adds or changes tests |
| **Handed**  | The new and changed tests                                                             |
| **Returns** | Findings, each with where it is and why it matters                                    |
| **Then**    | The session fixes what holds up, and the pull request says what each one found        |

[`plugins.test.reviewers`](../reference/config/plugins.md#pluginstest),
once written, **is the whole list,** so list `lunamill-test-reviewer` to
keep it. A [small change](../workflow/build.md#sizing-the-work-to-the-change)
gets no test reviewer.

## Conflicts

### `resolver`

```yaml
plugins:
  conflicts:
    resolvers:
      - skill: regenerate-api-client
        files:
          - src/generated/**
```

| Step        | What happens                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------- |
| **Called**  | By `lunamill-resolve-conflicts` and `lunamill-deps`, when a conflicted file matches its `files`     |
| **Handed**  | The conflicted files that match, with the merge still in progress                                   |
| **Returns** | Each file resolved and staged, or word that it can't                                                |
| **Then**    | The session runs the gate and pushes. "It can't" is a stop: nothing is pushed, and you are told why |

A resolver is read from your default branch's copy, never a pull
request's, so a new one is used once it has merged. npm's lock file needs
none: [`commands.relock`](../reference/config/commands.md#commandsrelock)
rebuilds it.

## Adding one

1. Write the skill or agent, and try it by hand.
2. Name it under its role in `.lunamill/config.yaml`.
3. Run `lunamill config check`, which names a missing file or the wrong
   kind, then `lunamill sync`.
4. Run `lunamill plugins`:

   ```text
   skill lunamill-refine refiner
   agent migration-reviewer reviewer db/migrations/**
   skill lunamill-mutate prover
   agent lunamill-test-reviewer test-reviewer
   ```

**It worked when** your plugin is in that list, in its role. A
[preset](presets.md) can add plugins too, and you leave one out with
`off: true`.

A plugin can't add a step or reorder them
([Why it works this way](../about/design.md#the-order-of-the-workflow-is-fixed)).
