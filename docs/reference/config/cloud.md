# `cloud`

Where a [session in the cloud](../../cloud/cloud-builds.md) runs, what it
may reach, and how long it may run. It holds for every one: a build, a
conflict fix, a review or its answer, and a dependency update.

```yaml
cloud:
  allowed-hosts:
    - repo.packagist.org
  max-minutes:
    build: 300
```

| Key             | What it sets                                               | Default                        |
| --------------- | ---------------------------------------------------------- | ------------------------------ |
| `runner`        | Which [cloud runner](../glossary.md#cloud-runner) runs it  | `github-actions`, the only one |
| `allowed-hosts` | The hosts a session may reach, besides the npm registry    | None                           |
| `max-minutes`   | How long each kind of session may run before it is stopped | By kind, in its section below  |

- **`runner` needs no line.** `github-actions` is the default and the
  only runner built, and `lunamill config check` stops on any other.
- **These keys do nothing until
  [builds in the cloud](../../cloud/cloud-builds.md#what-it-needs) are set
  up.** What starts a build from the board is
  [`builds`](builds.md#builds).
- **What a session needs installed** goes in
  [`commands.before-cloud-session`](commands.md#commandsbefore-cloud-session),
  which runs before it starts.

## `cloud.allowed-hosts`

A session in the cloud reaches the npm registry and no other host, so
list one a command downloads from:

```yaml
cloud:
  allowed-hosts:
    - repo.packagist.org
    - "*.example.com" # every host under example.com
```

- **List few.** A
  [hijacked session](../../security/risks.md#in-the-cloud)
  could send what it was handed to any of them.
- **[`commands.before-cloud-session`](commands.md#commandsbefore-cloud-session)
  needs no entry,** since it runs before the session starts, outside its
  sandbox ([What a cloud run is](../../security/cloud-runs.md#what-a-cloud-run-is)).
- **Write the name alone,** and quote one that starts with `*.`.
  `lunamill config check` stops on a path, a port, an IP address,
  `*.com`, and the code host's own hosts:

  ```text
  .lunamill/config.yaml: cloud.allowed-hosts can't name GitHub: a session in the cloud has no GitHub access
  ```

- **A [preset](../../concepts/presets.md#how-presets-combine)'s hosts and
  yours add up.** `allowed-hosts: none` drops the preset's.

## `cloud.max-minutes`

How long each kind of session may run before the cloud runner stops it.
Raise one when sessions are cut off mid-task.

```yaml
cloud:
  max-minutes:
    build: 300
```

| Key            | The session it limits                                       | Default minutes |
| -------------- | ----------------------------------------------------------- | --------------- |
| `build`        | Building a ticket                                           | `230`           |
| `conflicts`    | Fixing a pull request's conflicts with the default branch   | `110`           |
| `review`       | Reviewing a pull request, or answering its review or its CI | `50`            |
| `dependencies` | Working through dependency updates                          | `50`            |

- **Each is a whole number of minutes above zero.**
- **Run `lunamill sync` after changing one, and commit from your
  computer.** It writes the minutes into `.github/workflows/lunamill.yml`,
  which a session in the cloud can't commit, and `lunamill config check`
  fails until you do.
- **The cloud runner may stop a job sooner**
  ([its limits](../../integrations/github-actions.md#limits-that-come-from-github)).
