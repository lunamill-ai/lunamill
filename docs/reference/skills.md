# Skills and agents

Every [skill](glossary.md#skill) and [agent](glossary.md#agent-reviewer)
Lunamill brings. An agent here is a reviewer a
[session](glossary.md#session) launches, which changes nothing.

You call a skill as a slash command, with the ticket or pull request
number after it, such as `/lunamill-refine 12`. The others take what you
want looked at in your own words, such as
`/lunamill-diagnose the login test fails on CI`, or nothing
([Skills in Claude Code](../integrations/claude-code.md#skills-in-claude-code)).
Typing `/lunamill` lists them.

## At a glance

| Slash command                                                                         | What it does                                                             | Written to your repository             |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------- |
| [`/lunamill-refine 12`](../workflow/refine.md#lunamill-refine)                        | Turns a ticket into a spec a builder can start from                      | Always                                 |
| [`/lunamill-build 12`](../workflow/build.md#lunamill-build)                           | Builds a ticket to a reviewed pull request                               | Always                                 |
| [`/lunamill-address-review 280`](../workflow/review.md#lunamill-address-review)       | Works a pull request's review until it can merge                         | Always                                 |
| [`/lunamill-resolve-conflicts 280`](../workflow/review.md#lunamill-resolve-conflicts) | Merges your default branch into a pull request and settles the conflicts | Always                                 |
| [`/lunamill-diagnose`](#lunamill-diagnose)                                            | Finds a bug's cause before any code changes                              | Always                                 |
| [`/lunamill-mutate`](#lunamill-mutate)                                                | Proves a test can fail                                                   | Always                                 |
| [`/lunamill-trace`](#lunamill-trace)                                                  | Traces a change to the rules through every kind of change                | Always                                 |
| [`/lunamill-deps`](../cloud/dependency-updates.md#lunamill-deps)                      | Moves dependency pull requests toward merged                             | With a `.github/dependabot.yml`        |
| [`/lunamill-design`](../reviews/website-review.md#lunamill-design)                    | Designs a visible change to a website, with mockups                      | With [`site`](config/site.md#site) set |

`lunamill sync` removes one again when what wrote it is undone. A
[plugin](../concepts/plugins.md#the-roles) of yours can stand in
for the refiner, builder, prover, test reviewers, and conflict resolvers.

## `lunamill-diagnose`

Finds the cause of a bug, a flaky test, or a slowdown before changing any
code. Say what's wrong after the command. It builds one command that fails on the exact symptom, then tests
the likely causes one change at a time.

## `lunamill-mutate`

Proves a test can fail, for a test written after its code or never seen
failing: name the test after the command, such as
`/lunamill-mutate tests/login.test.ts`. It breaks the code one way at a time, watches the test go red,
and puts the code back. It is the [prover](../concepts/plugins.md#prover)
a build calls, unless your config names your own.

## `lunamill-trace`

Run it alone, on a branch that changes the [rules](glossary.md#rules), a
skill, an agent, or a workflow. A fresh agent traces each kind of change in `.lunamill/change-types.md` through the
rules as they would stand. It reports any kind that got heavier, lighter,
or ambiguous, and any two rules that now disagree, on the pull request or
in the session.

It needs `.lunamill/change-types.md`, your list of the kinds of change your
repository gets, each with a real example. Without it, the trace stops and
the pull request stays a draft. The file looks like this:

```markdown
# Change types

| Kind                                               | Example                                |
| -------------------------------------------------- | -------------------------------------- |
| A small bug fix with no change to what a user sees | the guard passing an empty config file |
| Docs only                                          | the quick start's install line         |
```

## The built-in agents

| Agent                       | What it reads                                                                                                                                                 | Written to your repository                                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `lunamill-ticket-readiness` | A refined ticket, cold, listing every question a builder would still ask                                                                                      | Always                                                                                                                                                                                                                                           |
| `lunamill-ticket-reader`    | One ticket and the code it would change, for a session that [refines several](../workflow/refine.md#several-tickets-at-once). It writes nothing to the ticket | Always                                                                                                                                                                                                                                           |
| `lunamill-test-reviewer`    | New or changed tests: one behavior each, each able to fail, no waits on a timer                                                                               | Always                                                                                                                                                                                                                                           |
| `lunamill-ui-reviewer`      | A change to a website's look, through `lunamill site compare`'s pictures and the states the change is about. Slow                                             | With `site` set. It runs once you list it under [`plugins.build.reviewers`](config/plugins.md#pluginsbuild)                                                                                                                                      |
| `lunamill-e2e-reviewer`     | New or changed browser tests, for what only a browser test gets wrong                                                                                         | With [`commands.end-to-end`](config/commands.md#commandsend-to-end) set. It runs once you list it under [`plugins.test.reviewers`](config/plugins.md#pluginstest), with `lunamill-test-reviewer` beside it, since your list replaces the default |

None of them runs the test suite.
