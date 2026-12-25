# Design

Read against `main` at `25d3cb8`.

## Where it goes

- **`src/lib/credentials.mts`:** a reader for one named text value beside a kept credential, from the file alone, null when there is none or the file can't be read. `keptDays` already does this for its two days; share its `day` helper rather than repeat it. `writeCredential` needs no change: `login` passes `signed-in` as a second value. YAML reads the plain ISO time back as text, not as a date.
- **`src/telemetry/settings.mts`:** the entry's name `signed-in`; `signInAt(env)`, the kept time for `apiHost(env)`, or null when it is missing or is not a time; and one `paused(env)`, true when `turnedOff(process.env)` or `turnedOff(env)` says so, which `recording` in `record.mts` and `emit` then use in place of their own copies of that check. `signedIn(env)` exists and means something else: whether the file holds a key.
- **`src/telemetry/spool.mts`:** `clear()`, which removes every event `list()` gives, sets `failures`, `next`, and `lastError` back to none, keeps `lastSent`, `notRecorded`, and `refused`, and returns how many it removed.
- **`src/telemetry/commands.mts`:** `login` writes the key and `signed-in` together, from `d.now()` once `requestKey` has returned the key, then clears the spool. That order matters: cleared first, an event a running session adds with the old key would go with the new one. `logout` removes the credential, then clears the spool only when there was one to remove. `login` reads the earlier key before it writes the new one, from the file alone, as `logout` does with `telemetryKey({ ...d.env, [KEY_NAME]: "" })`. After its two lines are printed, so a slow answer holds up nothing the person waits for, it posts `/v1/keys/revoke` with that key and ignores a failure. Share that call with `logout`.
- **`src/telemetry/sessions.mts`:** `SessionRecord` gains `paused?: true`, `sendsFrom?: string`, and `keyedFrom?: string`. `readRecord` returns null for a record whose `sendsFrom` or `keyedFrom` is there and is not a time, as it does for `firstSeen`. Two functions:
  - `touch(env, record, now)` applies lines 13, 15, and 16 to the record, writes it only when something changed, and returns it.
  - `sendingFrom(env, record)` returns the moment of line 10, or null when the session may not be sent: it is `paused`, there is no key, or the key has no sign-in moment and the record no `keyedFrom`.
- **`src/telemetry/session-send.mts`:**
  - `machineSessions`: `firstSeen` and `send` touch the record they ensure. `send` still sweeps first, and touches when `recording` is false too, since that is how a paused command marks its session.
  - `sendSession` and `endSession` ask `sendingFrom` before they read anything, and return when it is null. `sendSession` passes the moment to `sessionEvents` and `workEvent`, whose `firstSeen` option becomes `from`. `publish.mts` calls `workEvent` too, with the run's start.
  - `sweep`: after the check that removes a record gone or older than 30 days, and before the quiet hour, pass over a session whose `sendingFrom` is null or later than `newest`.
- **`src/session-end.mts`:** `recordOf`, which `lunamill session-start` and `lunamill session-end` both run, touches the record it ensures, with `d.now()`.
- **`src/ticket.mts`** needs no change: the clock and the cost note count from `firstSeen`, which nothing here moves.
- **`packages/telemetry`** needs no change, `MODEL.md` included: no event, field, or sender is added, so lunamill.ai's copy stays in step.

## Contracts

- The credentials file, under `telemetry`, then the API's host: `LUNAMILL_TELEMETRY_TOKEN` and `signed-in`, a text such as `2026-12-24T14:00:03.512Z`.
- A session's record, in `sessions/` under the spool's folder: `paused`, only ever `true` or left out, `sendsFrom`, and `keyedFrom`. #153 adds its own marks beside them and reads `sendsFrom`, so keep these names.

## States

| The session's record                     | Key with a sign-in moment                     | Key with none                          | No key   |
| ---------------------------------------- | --------------------------------------------- | -------------------------------------- | -------- |
| No field of the three                    | Sent from the later of first seen and sign-in | Not sent, until touched                | Not sent |
| `keyedFrom`                              | The same: `keyedFrom` is not read             | Sent from the later of the two         | Not sent |
| `sendsFrom`, with or without `keyedFrom` | As above, and never before `sendsFrom`        | As above, and never before `sendsFrom` | Not sent |
| `paused`                                 | Not sent, until touched unpaused              | Not sent, until touched unpaused       | Not sent |

## Edge cases

- **A stretch or a window that spans the moment** is cut there and gets the ID of its cut start, as with first seen today, so sending it again gives the same ID.
- **A skill that started before the moment and is still open:** its requests after the moment are sent, and no run is. A skill it starts later is sent with `parent` naming the unsent run, as happens with first seen today.
- **A session that ran unpaused, then has a command prefixed with `DO_NOT_TRACK=1`** is marked by that command, and what it had not sent yet is not sent. That is line 13 as written.
- **A session paused, resumed unpaused on a machine with no key, then signed in on:** it sends from the sign-in, since the resume took the mark off.
- **A session that ran with the variable's key, is resumed without it, then resumed with it again:** the resume with no key takes `keyedFrom` off, so it sends from the last resume, and nothing from the time with no key.
- **A session that ended with the variable's key and is never resumed, on a machine whose variable then holds another key:** what an earlier send missed goes with the new key, as today. Nothing ties a record to one key.
- **A machine signed in, with the variable set for one session:** that session's sweep passes over the machine's other sessions, which have no `keyedFrom`, and a later send with the machine's own key still sends them.
- **A session sending with the earlier key as it is revoked** gets a 401. Its events wait, `status` shows the error, and the next try, 30 seconds later or more, sends them with the new key.
- **A forked session** has a record of its own, first seen at the fork, so the paused session's requests its transcript repeats are dated before it and not sent.
- **A clock left running by a paused session** keeps its start, and the window it closes later is cut at `sendsFrom`.

## Risks and rollback

A wrong moment sends too little, never too much, and the transcripts last 30 days. An older Lunamill on the same machine doesn't know the fields and sends as before: it keeps them in the record it rewrites. Reverting the pull request leaves the fields ignored. A test that touches records has to set `LUNAMILL_TELEMETRY_SPOOL`, as the ones there do: the suite runs with `LUNAMILL_TELEMETRY=off`, so one that touched the real folder would mark the session running it as paused.

## Dependencies

None open: #147 has merged. #153 and #160 wait on this one, both recorded.
