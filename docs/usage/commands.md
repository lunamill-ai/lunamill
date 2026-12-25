# Usage reporting's commands

_Early access: app.lunamill.ai is invite-only for now._

These are the commands for [usage reporting](README.md), with what each one
prints. They aren't in `lunamill --help` yet. Some of their lines say
"telemetry", which means usage.

## `lunamill login`

Signs this machine in, and starts sending. [Turn it on](README.md#turn-it-on)
shows it working. When it doesn't, it prints one of these:

| Message                                                                                            | What to do                                                                                                         |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `✗ lunamill.ai is not open to this account yet.`                                                   | Nothing yet: app.lunamill.ai is invite-only, and there is no way to ask for an invitation                          |
| `✗ Could not reach https://api.lunamill.ai. Check your connection, then run lunamill login again.` | Check your network connection and run it again. If your connection works, lunamill.ai may be down: try again later |
| `✗ The code expired before it was confirmed. Run lunamill login again.`                            | Run it again, and confirm the code within 15 minutes                                                               |
| `✗ https://api.lunamill.ai did not start a sign-in (REASON).`                                      | Try again later                                                                                                    |
| `✗ https://api.lunamill.ai refused the sign-in (REASON).`                                          | Run it again for a new code                                                                                        |

## `lunamill logout`

Revokes this machine's key, removes it, and stops sending:

```console
$ lunamill logout
Signed out of api.lunamill.ai. This machine sends nothing now.
```

## `lunamill telemetry status`

Says whether this machine sends, and what is waiting:

```console
$ lunamill telemetry status
On: sending to https://api.lunamill.ai, with the key from lunamill login.
Waiting to send: 14 events.
Last sent: 2026-12-24T13:51:07.220Z.
Last error: https://api.lunamill.ai answered 503.
Next try: 2026-12-24T14:10:07.220Z.
```

| First line                                         | What it means                                                                                                                |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `On: sending to …`                                 | It is working                                                                                                                |
| `On, but the last event was not recorded: REASON.` | Lunamill couldn't write the event on this machine. [What to check](README.md#it-says-on-but-the-last-event-was-not-recorded) |
| `Off: no key. Run lunamill login.`                 | This machine isn't signed in                                                                                                 |
| `Off: DO_NOT_TRACK is set.`                        | Your environment pauses it. Unset the variable to send again, with [what you did meanwhile](README.md#turn-it-off)           |
| `Off: LUNAMILL_TELEMETRY is off.`                  | The same, for that variable                                                                                                  |

A line that starts `Refused:` names a kind of event Lunamill made and then
didn't send, because a field in it wasn't valid. That is a fault in Lunamill,
and [an issue](https://github.com/lunamill-ai/lunamill/issues) with the line in
it gets it fixed.

## `lunamill telemetry show`

Prints each event still waiting on this machine, one to a line, as
[What is sent](what-is-sent.md) explains. It prints nothing when none waits.

## `lunamill telemetry flush`

Sends what waits now, without waiting for the next try:

```console
$ lunamill telemetry flush
Sent 14 events.
```

It prints `Nothing to send.` when nothing waits. When it fails, it exits 1 and
says why, such as `✗ https://api.lunamill.ai answered 503. Sent 0 before it.`
The number is how many went before it failed. The rest still wait.

## `lunamill telemetry report`

Sends what your code host records about your tickets and pull requests. The
[Report job](cloud-builds.md#the-report-job) runs it for you. By hand, it
reads your code host with your own sign-in there.

| Command                                | What it sends                                                                                                                           |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `lunamill telemetry report`            | The state of each ticket with the `lunamill` label that changed in the last 180 days, and the pull requests that changed in the last 14 |
| `lunamill telemetry report --days 180` | The same, with the pull requests of the last 180 days                                                                                   |
| `lunamill telemetry report --pr 34`    | Pull request 34, and the same tickets                                                                                                   |

```console
$ lunamill telemetry report --pr 34
Sent 119 events: 61 ticket states, 48 moves to Ready, 4 pull request states, and 6 CI runs. 3 were new to app.lunamill.ai.
```

When it can't read something, it says so on a line that starts `✗`, sends the
rest, and exits 1.

## The environment

| Variable                   | What it does                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `DO_NOT_TRACK`             | Pauses sending, unless it is `0`, `off`, `false`, or `no`                                        |
| `LUNAMILL_TELEMETRY`       | Pauses sending when it is `0`, `off`, `false`, or `no`                                           |
| `LUNAMILL_TELEMETRY_TOKEN` | Holds a key to send with, in place of the machine's own. Builds in the cloud get theirs this way |

A pause only puts sending off: what you do meanwhile goes once it is over
([Turn it off](README.md#turn-it-off)).
