# Usage reporting

_Early access: app.lunamill.ai is invite-only for now._

See what each ticket cost, and how long agents worked on it, on
[your dashboard](dashboard.md). Reporting is off until you sign in, and it
never sends your code, your prompts, or a ticket's text
([What is sent](what-is-sent.md)).

## Turn it on

```console
$ lunamill login
Open https://app.lunamill.ai/activate?code=WDJB-MJHT and confirm the code WDJB-MJHT.
✓ Signed in as sam. This machine now sends its usage to api.lunamill.ai.
Once a session ends, its usage shows on your dashboard: https://app.lunamill.ai
```

Open the address, sign in with your
[code host](../reference/glossary.md#code-host) account, and confirm the
code within 15 minutes. The machine then gets a key of its own, which can
only send usage. It is kept in
[the file on your machine](../security/credentials.md#the-file-on-your-machine),
which a [session](../reference/glossary.md#session) can't read.

**Signing in sends nothing your sessions did before it.** A session that is
running when you sign in sends what it does from then on, so your dashboard
starts empty.

An account with no invitation sees this, and nothing is sent. There is no way
to ask for one yet:

```text
✗ lunamill.ai is not open to this account yet.
```

[The commands' page](commands.md#lunamill-login) has what else it can print.

To send the usage of builds in the cloud too, see
[Usage from builds in the cloud](cloud-builds.md#turn-it-on).

## Check it

```console
$ lunamill telemetry status
On: sending to https://api.lunamill.ai, with the key from lunamill login.
Waiting to send: 0 events.
Last sent: 2026-12-24T14:06:43.118Z.
```

A first line that starts `On: sending` means you're set. An event is one fact to
send, such as [a request to a model](what-is-sent.md). `Last sent` appears once a
session has sent something, which happens when it finishes refining or building a
ticket, and when it ends.

To see it now, end a session in a repository that uses Lunamill, then run this
again. What that session cost is then on
[your dashboard](https://app.lunamill.ai).

## How it works

```mermaid
flowchart TD
  login(["You run lunamill login"]) --> session["A session works on your machine"]
  session -->|"Stage or session ends"| dash["Your dashboard shows it"]
  init(["You run lunamill init for builds in the cloud"]) --> cloud["A run works in the cloud"]
  init --> report["The Report job reads your code host"]
  cloud -->|"Run ends"| dash
  report --> dash
  classDef yours fill:#1d4ed8,color:#fff,stroke:#1d4ed8
  class login,init yours
```

| Where usage comes from                                      | What it sends                                                                                      |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A session on your machine, whether or not it works a ticket | [Each request to a model, its working time, and its skills and agents](what-is-sent.md)            |
| A run in the cloud                                          | [The same, once the run ends](cloud-builds.md#what-each-run-sends)                                 |
| The Report job                                              | [Each ticket's state, and each pull request's history and CI runs](cloud-builds.md#the-report-job) |

- **Sending never makes a command fail.** It prints nothing, and
  gives up after 3 seconds when lunamill.ai doesn't answer.
- **What can't be sent waits on your machine,** in
  `~/.local/state/lunamill/telemetry`, and a later command tries again. It
  keeps 30 days or 10 MB, and drops the oldest first.

## Turn it off

```console
$ lunamill logout
Signed out of api.lunamill.ai. This machine sends nothing now.
```

Signing in again later sends nothing from the time in between. Events that
were still waiting when you signed out are dropped, and `logout` says how
many.

- **To pause it,** set `DO_NOT_TRACK=1` or `LUNAMILL_TELEMETRY=off` in the
  environment you start a session in. What it does while paused is never
  sent, also after you unset it
  ([The environment](commands.md#the-environment)).
- **For one repository,** its owner sets
  [`telemetry: false`](../reference/config/telemetry.md#telemetry), which
  turns it off for everyone who works in it, and for its builds in the
  cloud. It takes effect on a machine once that commit is checked out there,
  and in the cloud once it merges. Usage already waiting on a machine is still
  sent, and so is [the number of a ticket built in another
  repository](what-is-sent.md#what-names-you-or-your-work).
- **For builds in the cloud alone,** see
  [their page](cloud-builds.md#turn-it-off).

**What you already sent stays** until [it is deleted](dashboard.md#delete-what-was-sent).

Signed in or not, Lunamill keeps a small record of each session on your
machine: its ID, where its transcript is, its repository, when it
started, and whether it ran paused, in a repository that turned usage
reporting off, or in one that sends no skill or agent names. Lunamill uses
the start to work out the cost a session posts on a ticket. The
transcript's place is never sent.

## When something goes wrong

### The dashboard shows nothing

Run `lunamill telemetry status`:

- **`Off`:** the rest of the line says why.
- **`On`, with events waiting:** `Last error` says what stopped them. Run
  `lunamill telemetry flush` to try again now.
- **`On`, with nothing waiting and no `Last sent`:** no session has sent
  anything yet. End one in a repository that uses Lunamill.
- **`On`, with a `Last sent`:** you may be signed in to the dashboard with
  another account. Your own dashboard shows only what the account that ran
  `lunamill login` sent.

### The dashboard is missing earlier work

Work from before you signed in is never sent, and neither is a session that
ran paused, or one from between a sign-out and the next sign-in.

### It says On, but the last event was not recorded

Lunamill couldn't write the event on your machine, and the rest of the line is
the error. Check that `~/.local/state/lunamill/telemetry` can be written to and the disk
has room. The next event that is recorded clears it.
