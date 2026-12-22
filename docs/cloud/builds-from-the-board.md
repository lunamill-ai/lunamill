# Builds that start from the board

Move a ticket to Ready on your board, and a build of it starts in the
cloud. A small program of Lunamill's, the
[poller](../reference/glossary.md#poller), watches the board and starts
it.

## What you get

```mermaid
flowchart TB
    ready(["You move a ticket to Ready"])
    ready -->|"Within a minute"| hosted["Poller you host"]
    ready -->|"At the next pass"| scheduled["Poller on a schedule, in the cloud"]
    hosted --> prepare["Prepare claims the ticket, in the cloud"]
    scheduled --> prepare
    prepare --> session["Session builds it, in the cloud"]
    session --> publish["Publish checks and pushes, in the cloud"]
    publish -->|"CI passes"| pr["Pull request marked ready"]
    publish -->|"Build stops"| stopped["Ticket waits for you"]
    classDef yours fill:#1d4ed8,color:#fff,stroke:#1d4ed8
    class ready yours
```

| Step                          | What it gives you                                                                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [The poller](#the-poller)     | A comment on the ticket saying a build is starting, and the build                                                                            |
| Prepare, Session, and Publish | Commits made by the session, then checked and pushed by Publish, a job with no AI: [How a cloud run is contained](../security/cloud-runs.md) |
| The pull request              | A change ready for [review](../workflow/review.md)                                                                                           |

## What it needs

A [board](../workflow/board.md) with a Ready column, and
[builds in the cloud](cloud-builds.md).

## Turn it on

Choose where the poller runs when `lunamill init` asks, or set
[`builds.trigger`](../reference/config/builds.md#builds):

```yaml
builds:
  trigger: github-action # or own-server, or manual
```

| `trigger`       | What moving a ticket to Ready does                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `manual`        | Nothing. The default                                                                                                        |
| `own-server`    | Starts a build within a minute, through a [poller you host](hosting-the-poller.md), for your organization or one repository |
| `github-action` | Starts one at the next pass of a schedule on the cloud runner                                                               |

### A scheduled poller: `github-action`

On your personal account, `lunamill sync` writes the schedule into
`.github/workflows/lunamill.yml`, whose job runs one pass:

```bash
lunamill poller --once
```

To change how often it passes, set
[`builds.poll-minutes`](../reference/config/builds.md#builds), run
`lunamill sync`, which rewrites the schedule, and merge it.

A repository that follows its organization's
[preset](../concepts/presets.md) shares the organization's poller, in
`lunamill-poller.yml` of its `lunamill-config` repository, which
`lunamill doctor` checks too:

```text
✓ lunamill.yml is enabled
✓ lunamill-poller.yml is enabled in acme/lunamill-config
```

To change how often it passes, an owner edits that file's `cron` line and
the preset's `builds.poll-minutes` together:
[`lunamill preset check`](../concepts/presets.md#checking-and-releasing)
fails when they differ.

- **It starts a build at its next pass.** The cloud runner starts
  scheduled runs late when it is busy, so with passes 5 minutes apart, a
  build starts 5 to 15 minutes after the ticket moves.
- **On a private repository, each pass costs at least a minute,** whether
  or not a ticket was Ready. `lunamill init` suggests 30 there:

  | `poll-minutes` | Passes a month |
  | -------------- | -------------- |
  | 5, the default | 8,640          |
  | 10             | 4,320          |
  | 15             | 2,880          |
  | 30             | 1,440          |
  | 60             | 720            |

**It worked when** `lunamill doctor` shows `✓ lunamill.yml is enabled`,
and a ticket you move to Ready gets a comment saying its build is
starting, within one interval and a few minutes.

### No trigger: `manual`

Moving a ticket to Ready records your approval. To build it, type
`/lunamill-build 12` in a session.

## How it works

### The poller

At each pass, for each ticket in Ready with the
[lunamill label](../workflow/tickets.md#which-tickets-are-lunamills) and
no open blocker, top first, the poller comments that a build is starting,
and starts it. A nightly pass releases a ticket whose build never claimed
it within 24 hours.

**An organization has one poller for all its repositories,** which
[`lunamill init --org`](../get-started/organization.md#set-an-organization-up-once)
sets up. On a schedule it builds each repository whose config in effect
says `builds.trigger: github-action`, and on a server you host, those that
say `own-server`. The board, Ready column, label, hourly limit, and
interval are the preset's, and
[a repository can't set its own](../concepts/presets.md#when-sync-says-the-poller-reads-something-else).

#### What it reads

A poller you host reads these variables:

| Variable                   | What it is                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `LUNAMILL_SERVES`          | Your organization, such as `acme`, or one repository, such as `your-name/your-repo`                              |
| `LUNAMILL_APP_CLIENT_ID`   | Which App it signs in as                                                                                         |
| `LUNAMILL_APP_PRIVATE_KEY` | [A key of that App's](../integrations/github-organizations.md#a-key-for-a-poller-you-host), made for this server |
| `LUNAMILL_BOARD_TOKEN`     | Without an App, the access token in [Secrets](../security/credentials.md#secrets)                                |

At every pass it reads one repository's `.lunamill/config.lock`, or an
organization's `lunamill-preset.yaml`, on the default branch, so a change
reaches it within a minute of merging. Its log says what it read:

```text
config from .lunamill/config.lock on main: board 1, ready column "Ready", label "lunamill", 20 builds an hour
```

The board must belong to the account that owns the repository. The
poller names any old variable it no longer reads, such as
`LUNAMILL_BOARD_OWNER`, for you to take out.

#### When the poller and Lunamill differ

The [poller's image](hosting-the-poller.md#turn-it-on)
and Lunamill update separately. When a key has changed in a way the
poller can't read, it polls nothing and names both versions:

```text
not polling: .lunamill/config.lock on main: tickets.columns.ready: must be one column, or none: only a ticket you approved goes there (written by Lunamill 0.3.0, and this poller is 0.2.0: run ghcr.io/lunamill-ai/lunamill-poller:0.3.0)
```

Run the image it names.

#### Its limits

- **It starts at most 20 builds an hour,** or what
  [`builds.max-per-hour`](../reference/config/builds.md#builds) says.
  Several run at once.
- **It never retries a build.** One that failed to start leaves a comment
  with the reason, and the ticket waiting on you.

## When something goes wrong

### When its log says `not polling:`

A poller you host logs why it starts nothing:

| What its log says                                                                      | What to do                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `not polling: no .lunamill/config.lock on main yet`                                    | Merge the pull request `lunamill init` opened                                                                                                                |
| `not polling: builds.trigger is manual on main, not own-server`                        | Set `builds.trigger: own-server`, and merge it                                                                                                               |
| `not polling: builds.trigger is github-action on main, not own-server`                 | Stop the poller you host: the schedule starts builds now                                                                                                     |
| `not polling: tickets.board is not set on main`                                        | Set [`tickets.board`](../reference/config/tickets.md#tickets)                                                                                                |
| `not polling: .lunamill/config.lock on main:` and a key's fault                        | Fix that key, or run the newer image it names                                                                                                                |
| `not polling: nothing to sign in with`                                                 | Set the variables the line names                                                                                                                             |
| `not polling: GitHub refused the App's key`                                            | Make [a new key](../integrations/github-organizations.md#a-key-for-a-poller-you-host): this one was deleted, or is another App's                             |
| `not polling: acme/billing follows the preset in acme/lunamill-config`                 | Stop this poller. The one [your organization hosts](hosting-the-poller.md#for-an-organization) starts that repository's builds, so set one up if it has none |
| `not polling: no lunamill-preset.yaml in acme/lunamill-config on main yet`             | Have an owner run [`lunamill init --org`](../get-started/organization.md#set-an-organization-up-once), or install the App on that repository                 |
| `not polling: lunamill-preset.yaml in acme/lunamill-config on main:` and a key's fault | Fix that key in the preset                                                                                                                                   |
| `not polling: tickets.board is not set in lunamill-preset.yaml`                        | Set `tickets.board` in the preset                                                                                                                            |
| `acme/web: read failed`, and the code host's refusal                                   | Install the App on that repository. The others are still served                                                                                              |

### When the schedule fails

`lunamill status` flags a Ready ticket that has waited the schedule's
interval and 15 minutes more:

| What you see                                                             | What to do                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| "not started, is the poller's job in lunamill.yml running?"              | Run `lunamill doctor`, and read the poller job's last run                       |
| `lunamill doctor` says `lunamill.yml is disabled`                        | Do what it says to switch it back on                                            |
| The poller's job failed with `not polling: LUNAMILL_BOARD_TOKEN not set` | Run `lunamill init` to add the board's token                                    |
| "not started, is the poller acme hosts running?", after 5 minutes        | Ask who hosts it to read [its log](hosting-the-poller.md#when-something-fails)  |
| "not started, is the poller in acme/lunamill-config running?"            | Run `lunamill doctor`, and read that repository's last run of "Lunamill poller" |

## Integrations

- [GitHub Projects](../integrations/github-projects.md)
- [GitHub Actions](../integrations/github-actions.md)
- [GitHub organizations](../integrations/github-organizations.md)
