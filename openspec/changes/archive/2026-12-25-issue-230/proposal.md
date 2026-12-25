# Proposal

From [lunamill-ai/lunamill#230](https://github.com/lunamill-ai/lunamill/issues/230), whose "Proposed docs" holds the approved transcripts and docs lines.

## What and why

`lunamill login` turns usage reporting on for a machine. It also sends what that machine did before: every session of the last 30 days, in every repository on it that uses Lunamill. Someone who signs in today hasn't agreed to share last week's work, and the command doesn't say it will.

Lunamill keeps a small record of each session on the machine whether or not it has a key: the session's ID, where its transcript is, the repository, and when Lunamill first saw it. Once there is a key, the next send goes through every recorded session whose transcript still exists, and sends its requests, working time, and skills and agents. Coding agents keep transcripts for 30 days by default.

Reproduced on 2026-12-24 against `main` with a fake server: a session ran and ended on a machine with no key, and nothing was queued. The machine then got a key, and the next session to end sent the earlier session's `session.request` event, dated nine days before.

**A pause leaks the same way.** With `DO_NOT_TRACK=1` or `LUNAMILL_TELEMETRY=off` set, nothing is sent, but the sessions are still recorded, and the next send after the variable is unset sends them. Reproduced the same way: a session that ran and ended under `DO_NOT_TRACK=1` was sent once the variable was gone.

## Done when

- After `lunamill login`, nothing dated before the machine signed in is sent, from any repository.
- A session that was running when the machine signed in sends only what came after.
- Signing out and in again sends nothing from the time in between.
- A machine that has been signed in all along still sends what an earlier send missed, as today.
- The sentence in the usage reporting docs (#147) that says signing in also sends the last 30 days is removed in the same pull request.

## Not doing

- A `Signed in` line, or any other new line, in `lunamill telemetry status`.
- A way to send the earlier days on request.
- Holding back a pull request's, a CI run's, or a ticket's history from before the sign-in.
- Dropping events that were already waiting when a pause begins. They go once it is over.
- Any change to what a cloud run's Publish or the Report job sends.
- A line that says the earlier key was revoked, or could not be.
- The repository's setting that turns reporting off, which is #153.

## Decisions

- Signing in sends only what comes after it, and the launch waits on this (owner, 2026-12-24).
- #160 waits on this: launching first would send people's earlier sessions without asking. #153 waits on it too, for how a record says to pass a session over.
- **Events still waiting at sign-out are dropped, and `logout` says how many** (owner, 2026-12-25). Kept, they go with the next account's key: on `main`, an event made while signed in as one account waited through `lunamill logout` and was sent with the next account's. `logout` doesn't try to send them first, since it is the command whose job is to stop sending.
- **What a session does while paused is never sent** (owner, 2026-12-25).
- **On a person's machine, a session sent with `LUNAMILL_TELEMETRY_TOKEN`'s key is sent only from when it first ran with it** (owner, 2026-12-25). A cloud run is unchanged: its machine is new, and Publish sends that run's own usage and reads no session record.
- **A pull request's and a ticket's history is still sent,** dates from before the sign-in included, and the docs say so (owner, 2026-12-25).
- **`lunamill telemetry status` gains no `Signed in` line** (owner, 2026-12-25). It prints what it prints today.
- The moment is kept with the key, as `signed-in` in the credentials file, so `lunamill logout` removes both and a session can't read or move it. A machine that signed in before this ships has none, and each of its sessions is sent from when it first runs on the new version, until its next `lunamill login`. There is no migration: only invited accounts are signed in today.
- Lunamill still records sessions with no key: the cost a session posts on a ticket counts from when Lunamill first saw it.
- **A pause marks a session where Lunamill touches its record:** `lunamill session-start`, `lunamill session-end`, and a `lunamill ticket` or `lunamill pr` command that starts or closes the session's window. The draft said "each `lunamill` command it runs", which would let one `DO_NOT_TRACK=1 lunamill telemetry status` stop the whole session's usage.
- **The record holds two times, not the draft's one:** `sendsFrom`, when the session last came out of a pause, and `keyedFrom`, since when it has run with a key that has no sign-in moment. With one, a session that came out of a pause with no key would be sent with a key it never ran with. A session that runs with no key loses its `keyedFrom`, so what it does then is never sent when the variable is set again.
- **Signing in again revokes the earlier key** (owner, 2026-12-25). Today `lunamill login` writes the new key over it and never revokes it, so it keeps working on lunamill.ai. It is revoked the way `lunamill logout` revokes one, only once the new key is kept, so a sign-in that fails leaves the machine sending. When lunamill.ai can't be reached for it, the sign-in still stands and nothing is said, as with `logout`: the Machines page on the dashboard can revoke it.
- **Four of the docs lines were reworded in the pull request** (owner, 2026-12-25), after `docs-reader` read them cold: the README's on signing in, on a pause, with the same one on the commands page, and on what the record is for, and "What is sent" on a pull request's or a ticket's history. "The docs lines that change" gives them as they are now.
- **Dropping what waits also clears the last failure.** Otherwise `status` would show `Last error` and `Next try` for events that are gone, and a new sign-in could wait up to 6 hours on the old key's failures before it sends anything.
