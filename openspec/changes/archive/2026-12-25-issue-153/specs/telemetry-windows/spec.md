## ADDED Requirements

### Requirement: A window of a repository that is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A window of a repository that is off

- **WHEN** a `lunamill ticket` or `lunamill pr` command closes a window that is sent under the repository the command ran in, a tied agent's window included, and that checkout's telemetry is off or its config can't be read
- **THEN** no `session.work` is sent for the window, then or later. The clock restarts and the cost note is posted as today, and the session's other events are sent as `telemetry-session-send` says.

### Requirement: A clock notes its pull request's repository is off

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A clock notes its pull request's repository is off

- **WHEN** `lunamill pr cost P` runs in a checkout whose telemetry is off or whose config can't be read
- **THEN** the clock notes it beside the pull request's repository, for as long as it holds that repository. When `claim`, `refining`, a session's end, or the sweep closes a window whose clock holds the note, no `session.work` is sent for it, and the clock restarts as today.

## MODIFIED Requirements

### Requirement: One event for each window

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: One event for each window

- **WHEN** a window is closed with telemetry on
- **THEN** With telemetry on, each closed window sends one `session.work`. Its `data.start` is the window's start, or the moment the session sends from when that is later, its `at` is the window's end, and its `ticket`, `pr`, and `stage` are the window's. A window with a pull request names no ticket. A window that ends at or before its start, or at or before that moment, sends nothing. A tied agent's window follows its session's moment. "A window of a repository that is off" and "A clock notes its pull request's repository is off" say which windows send none.

### Requirement: A tied agent's window event

Lunamill SHALL behave as this line says: With telemetry on, each window of "A tied agent's window" that closes sends one `session.work`: its `ticket` is the agent's ticket, its `stage` is `refine`, its `session` is the agent's own session ID ("A session of its own" in `telemetry-agent-session`), and its `data.start`, `at`, and `id` are as for any window. So no session's windows overlap. "A window of a repository that is off" and "A clock notes its pull request's repository is off" say which windows send none.

#### Scenario: A tied agent's window event

- **WHEN** a window of "A tied agent's window" closes with telemetry on
- **THEN** With telemetry on, each window of "A tied agent's window" that closes sends one `session.work`: its `ticket` is the agent's ticket, its `stage` is `refine`, its `session` is the agent's own session ID ("A session of its own" in `telemetry-agent-session`), and its `data.start`, `at`, and `id` are as for any window. So no session's windows overlap. "A window of a repository that is off" and "A clock notes its pull request's repository is off" say which windows send none.
