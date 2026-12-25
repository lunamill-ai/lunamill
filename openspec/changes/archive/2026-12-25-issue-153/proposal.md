# Proposal

From [lunamill-ai/lunamill#153](https://github.com/lunamill-ai/lunamill/issues/153), whose "Proposed docs" holds the approved transcripts and docs page. "Line N" below is the numbered Spec line of the ticket.

## Why

Whether usage is sent is decided only by the person running the command: a machine sends once it holds a key from `lunamill login`, and stops with `lunamill logout`, `LUNAMILL_TELEMETRY=off`, or `DO_NOT_TRACK=1` (`turnedOff` and `telemetryKey` in `src/telemetry/settings.mts`). Nothing in a repository's settings has a say.

The events describe a repository, though: its tickets, pull requests, and build stages. So a contributor who has run `lunamill login` and works a ticket in someone else's repository sends that repository's events to their own lunamill.ai workspace, and the repository's owner cannot stop it. Once #148 and #150 land, the owner can stop cloud builds by deleting the secret, but still not contributors' machines.

## What changes

A repository setting in `.claude/lunamill.yaml`, settable by a preset like any other:

```yaml
telemetry: false # true is the default
```

- **`true`, the default:** nothing changes. A machine sends only when it holds a key, and a cloud run's Publish sends only when the `LUNAMILL_TELEMETRY_TOKEN` secret is set.
- **`false`:** no command run in this repository writes or sends an event, on any machine, whatever key it holds, and a cloud run's Publish sends nothing even with the secret set.

The setting can only turn sending off. It never makes a machine without a key send, and a person's own `DO_NOT_TRACK` or `LUNAMILL_TELEMETRY=off` still wins when the repository says `true`.

## Not doing

- Stopping a contributor who edits their own copy of the config. The setting is the owner's request that Lunamill honors, as it honors `DO_NOT_TRACK`; the server can't tell where an event was made.
- Dropping events already waiting in a machine's queue.
- Any change to the workflow files `lunamill sync` writes, to `run-tickets.yml` or `session.yml`, or to which job gets the secret. The Report job still starts in a repository with `telemetry: false`, and ends after its one line.
- Listing the key in `docs/reference/config/README.md`, or moving its page under Reference, Config, in the menu: #160 does both at the launch.
- Counting the time a session spent on a ticket or pull request of a repository with `telemetry: false` under another repository, or sending it once that repository says `true` again. It is not sent at all.
- A line in `lunamill telemetry status` for `detail: stages`. `lunamill config get telemetry.detail` says it.
- Removing the record Lunamill keeps of each session on the machine. It is kept in a repository with `telemetry: false` too, and never sent.
- Stopping a repository on the same machine that still runs an earlier release: its commands send for the machine's other sessions as that release does, until it takes this one.

## Decisions

- A repository's `telemetry: true` wins over its preset's `false`, as with every other key, and `lunamill config explain` marks it `# over` the preset (owner, 2026-11-29).
- Built as early access, after #147 (owner, 2026-11-30). #147 merged on 2026-12-24. The key's page is `docs/reference/config/telemetry.md`, and its third line is the one #147's pages carry, `_Early access: app.lunamill.ai is invite-only for now._`.
- **Names since this ticket was written.** The owner's text above says `.claude/lunamill.yaml`: since #199 the file is `.lunamill/config.yaml`, the lock is `.lunamill/config.lock`, and the docs and every message say "config", not "settings". "Proposed docs" was brought up to those names, and to the commands added since, on 2026-12-24.
- **The page shows in the docs menu under "Usage reporting", marked "Early access", until the launch** (owner, 2026-12-24). The owner's text says "like #147's pages", and those went from "published but unlisted" to the menu with a badge (owner, 2026-12-24, on #147). The site builds only the pages it lists. The badge is one mark on a section, so the page is the last entry of "Usage reporting", labeled "The telemetry key". #160 moves it under Reference, Config, between `specs` and `tickets`, at the launch.
- Two repositories, and `lunamill-ai/lunamill.ai` merges first, as #147 settled for its pages (owner, 2026-12-24). The site reads this repository's `main` each time it builds and fails on a page it finds in no list, while an early-access section leaves out a listed page that isn't written yet. So the site's change alone alters nothing a visitor sees.
- `docs/reference/config/README.md` lists the key under "Every key" at the launch, in #160, not here (owner, 2026-11-30).
- #148 has merged. Publish's check is tried end to end with a real secret once this is built (owner, 2026-11-29): the pull request says it is left to the owner, since a build can't reach the secret.
- The setting follows `pr-review`: `true` or `false`, or a block, and `lunamill config get telemetry` prints `on` or `off`. `enabled` defaults to `true` here, so a block with only `detail` leaves sending on.
- **Each event follows the repository it is about, as that repository's config stands on the machine** (2026-12-24). A command, and `lunamill session-end`, also sends for the machine's other sessions that went quiet, whatever repository they ran in. So a ticket's or a pull request's event follows the checkout its command runs in, and a session's events follow that session's repository, the one whose main checkout its record names. Where its config is read is under "Spec", before line 8.
- **No event is about a repository with `telemetry: false`, also when the session began in another one** (owner, 2026-12-25). A session of repository A that also works a ticket or pull request in B, which is off, sends no `session.work` that names B. That time is counted for no ticket, and the session's requests, `session.working`, and runs still go under A. `lunamill pr cost` there notes it on the clock (line 43). A ticket of B's built in A, which is on, is still named on A's events, as `owner/b#12`, and the page says so (owner, 2026-12-25). B's `detail` plays no part: a `session.work` names no skill or agent.
- **A command run in a repository with `telemetry: false` still sends for the machine's other repositories' sessions.** The owner's text says no command run there sends an event. It sends none about that repository, which is what the setting promises, and the other repositories' usage doesn't wait on where the person happens to work.
- **What a session does while its repository says `false` is never sent, also after it says `true` again, and the same for the names `detail: stages` held back** (owner, 2026-12-24). The draft says `false` records nothing, and #230 built the same for signing in and for a pause. A session's events are read from its transcript when it sends, up to 30 days later, so without this a repository that turns telemetry back on would send the month it was off.
- Config that can't be read counts as off for now, and never as "was off": the session's work goes once the lock reads again. A stale lock is an everyday state between an edit and `lunamill sync`, and must not cost a session its usage.
- The cloud's checks are in Publish and in `lunamill telemetry report`, from the lock in the default branch's checkout, not in the workflow files: one place decides, and `lunamill sync` writes no new workflow line. A pull request that sets `telemetry: false` takes effect in the cloud once it merges.
- Events already in a machine's queue still go at its next send: the queue holds every repository's events, and they were made before.
- When more than one thing turns telemetry off, `lunamill telemetry status` names the first of: the environment, the repository's config, no key.
- `lunamill telemetry report` in a repository with `telemetry: false` prints `Telemetry is off: sent nothing.` and exits 0, as it does today with no key, so the Report job stays green. With a lock that can't be read it stops as it does today, with the lock's own message.
- `lunamill doctor` prints no line about the telemetry key in such a repository: its `?` line would ask for a key nothing uses.
- `lunamill init` and `init --org` follow the setting (owner, 2026-11-30). Where the config in effect, or the organization's preset, says `telemetry: false`, neither asks about the usage of builds in the cloud. `init --org` with the secret already stored says usage is off and why, instead of claiming it's on.
- `telemetry.detail` is part of this ticket, moved from #171 (owner, 2026-12-01). #171 has merged.
- **#230 has merged, as pull request #237 (2026-12-25), so this ticket waits on nothing open.** It gave a session's record `paused`, `sendsFrom`, and `keyedFrom`. This ticket adds `off` beside `paused`, and coming out of it writes `sendsFrom`, as the end of a pause does.
- **Only a session's own command takes a mark off** (2026-12-25), as with #230's pause. Another session's send marks a session it finds off and never takes a mark off, so it reads a repository's config only for a session it is about to send for.
- **A session's send leaves the names out itself, before the gate every event passes** (2026-12-25). A session counts as fully sent only once lunamill.ai has taken every event its send made, so runs dropped after that count would have each later command read its transcripts again. Line 30 changes that sentence of `telemetry-runs`.
- One docs sentence changes beyond the draft (2026-12-25): `docs/usage/README.md`'s list of what Lunamill keeps about each session also names the two marks (line 39).
- **A repository on the same machine that still runs an earlier release is not stopped** (2026-12-25): that release knows neither the setting nor the `off` mark. A contributor's own edit of the config has the same limit, and so has #230's sign-in moment. Under "Not doing".
