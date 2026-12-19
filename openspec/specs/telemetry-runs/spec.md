# telemetry-runs Specification

## Purpose

The `run.started` and `run.ended` events: which skill and agent runs a session's transcripts hold, where each came from, what it ran inside, and where a skill's run ends.

## Requirements

### Requirement: Run events in a send

Lunamill SHALL behave as this line says: With telemetry on, a send sends one `run.started` for each skill run and agent run that started at or after first seen, and one `run.ended` for each end of one (line 35). Their `ticket`, `pr`, and `stage` are null.

#### Scenario: Run events in a send

- **WHEN** a send is made with telemetry on
- **THEN** With telemetry on, a send sends one `run.started` for each skill run and agent run that started at or after first seen, and one `run.ended` for each end of one (line 35). Their `ticket`, `pr`, and `stage` are null.

### Requirement: A skill run from a Skill call

Lunamill SHALL behave as this line says: When a `Skill` tool call's result loaded the skill, which the next entry starting `Base directory for this skill:` shows, a `skill` run starts at the call's time, with `run` the call's ID and `name` its `skill` input.

#### Scenario: A skill run from a Skill call

- **WHEN** a `Skill` tool call's result loaded the skill, which the next entry starting `Base directory for this skill:` shows
- **THEN** A `skill` run starts at the call's time, with `run` the call's ID and `name` its `skill` input.

### Requirement: A skill a person typed

Lunamill SHALL behave as this line says: When a person types a skill as a slash command, recorded as a `user` entry holding `<command-name>/NAME</command-name>` followed by an entry starting `Base directory for this skill:`, a `skill` run starts at that entry's time, with `run` its `uuid` and `name` NAME.

#### Scenario: A skill a person typed

- **WHEN** a person types a skill as a slash command, recorded as a `user` entry holding `<command-name>/NAME</command-name>` followed by an entry starting `Base directory for this skill:`
- **THEN** A `skill` run starts at that entry's time, with `run` its `uuid` and `name` NAME.

### Requirement: A Skill call that loaded nothing

Lunamill SHALL behave as this line says: When a `Skill` call's result is an error, or no `Base directory for this skill:` entry follows it, no run starts.

#### Scenario: A Skill call that loaded nothing

- **WHEN** a `Skill` call's result is an error, or no `Base directory for this skill:` entry follows it
- **THEN** No run starts.

### Requirement: An agent run

Lunamill SHALL behave as this line says: When a session has a subagent transcript `agent-ID.jsonl`, an `agent` run starts at its first entry, with `run` the `toolUseId` in its `agent-ID.meta.json` and `name` its `agentType`.

#### Scenario: An agent run

- **WHEN** a session has a subagent transcript `agent-ID.jsonl`
- **THEN** An `agent` run starts at its first entry, with `run` the `toolUseId` in its `agent-ID.meta.json` and `name` its `agentType`.

### Requirement: The run.started event

Lunamill SHALL behave as this line says: A `run.started` holds `run`, `kind`, `name` unless its source is `personal`, `source`, and `parent`, and its `at` is the run's start. Its `id` is the same for the same `run`, and differs for another.

#### Scenario: The run.started event

- **WHEN** a `run.started` is made
- **THEN** A `run.started` holds `run`, `kind`, `name` unless its source is `personal`, `source`, and `parent`, and its `at` is the run's start. Its `id` is the same for the same `run`, and differs for another.

### Requirement: The run.ended event

Lunamill SHALL behave as this line says: A `run.ended` holds `run` and `ended`, and its `at` is the run's end. Its `id` is the same for the same `run` and `at`, and differs when either differs. An agent's end is its transcript's last entry when the send reads it, with `ended` `exact`, so an agent that has done more since is sent a later end.

#### Scenario: The run.ended event

- **WHEN** a `run.ended` is made
- **THEN** A `run.ended` holds `run` and `ended`, and its `at` is the run's end. Its `id` is the same for the same `run` and `at`, and differs when either differs. An agent's end is its transcript's last entry when the send reads it, with `ended` `exact`, so an agent that has done more since is sent a later end.

### Requirement: A skill from the repository

Lunamill SHALL behave as this line says: When a skill was loaded from the repository's `.claude/skills/`, its `source` is `lunamill` when its name is one of Lunamill's own skills, and `repository` otherwise. On a machine, the repository is the main checkout the git common directory belongs to, so a session in a worktree finds it. In a cloud run, it is the default branch's folder the session starts in.

#### Scenario: A skill from the repository

- **WHEN** a skill was loaded from the repository's `.claude/skills/`
- **THEN** Its `source` is `lunamill` when its name is one of Lunamill's own skills, and `repository` otherwise. On a machine, the repository is the main checkout the git common directory belongs to, so a session in a worktree finds it. In a cloud run, it is the default branch's folder the session starts in.

### Requirement: An agent's source

Lunamill SHALL behave as this line says: When an agent's `name` is one of Lunamill's own agents, its `source` is `lunamill`. When the repository's `.claude/agents/` defines an agent of that name, it is `repository`. When its `.meta.json` says `isBuiltIn: true`, or it has no `isBuiltIn` and its name is one of the coding agent's own (`general-purpose`, `Explore`, `Plan`, `fork`, `web-fetch`, `claude-code-guide`, and `statusline-setup`), it is `built-in`.

#### Scenario: An agent's source

- **WHEN** an agent run is read
- **THEN** When an agent's `name` is one of Lunamill's own agents, its `source` is `lunamill`. When the repository's `.claude/agents/` defines an agent of that name, it is `repository`. When its `.meta.json` says `isBuiltIn: true`, or it has no `isBuiltIn` and its name is one of the coding agent's own (`general-purpose`, `Explore`, `Plan`, `fork`, `web-fetch`, `claude-code-guide`, and `statusline-setup`), it is `built-in`.

### Requirement: A plugin's skill or agent

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A plugin's skill or agent

- **WHEN** a skill or agent comes from a plugin installed from the marketplace whose source is `anthropics/claude-plugins-official`, or from a marketplace the repository's `.claude/settings.json` lists under `extraKnownMarketplaces`
- **THEN** Its `source` is `plugin` and its `name` is `plugin:name`. The installed plugins are the entries of `plugins/installed_plugins.json` in the coding agent's config folder, each named `PLUGIN@MARKETPLACE`, and a marketplace's source is in `plugins/known_marketplaces.json` beside it. A skill's plugin is the entry whose `installPath` holds the folder the skill loaded from. An agent's is the entry for the `plugin` part of its `agentType`, `plugin:agent`: with no such entry, or one in two marketplaces, line 40 holds.

### Requirement: A skill bundled with the coding agent

Lunamill SHALL behave as this line says: When a skill was loaded from a folder with a `bundled-skills` segment in its path, its `source` is `built-in`.

#### Scenario: A skill bundled with the coding agent

- **WHEN** a skill was loaded from a folder with a `bundled-skills` segment in its path
- **THEN** Its `source` is `built-in`.

### Requirement: A personal run

Lunamill SHALL behave as this line says: When none of lines 36 to 39 holds, its `source` is `personal`, and its `run.started` has no `name`.

#### Scenario: A personal run

- **WHEN** none of lines 36 to 39 holds
- **THEN** Its `source` is `personal`, and its `run.started` has no `name`.

### Requirement: A marked skill

Lunamill SHALL behave as this line says: When a skill's `source` is `lunamill`, or its instructions hold the text `lunamill skill end`, it is marked: it stays open until an end mark names it, another run of the same skill starts, or line 49 ends it.

#### Scenario: A marked skill

- **WHEN** a skill's `source` is `lunamill`, or its instructions hold the text `lunamill skill end`
- **THEN** It is marked: it stays open until an end mark names it, another run of the same skill starts, or line 49 ends it.

### Requirement: An end mark ends a run

Lunamill SHALL behave as this line says: When an end mark names an open skill, the innermost open run of that name ends at the mark's call, with `ended` `skill-end`, and every run still open inside it ends there too, with `ended` `rule`. An end mark naming no skill that is open, and none line 45 covers, changes nothing.

#### Scenario: An end mark ends a run

- **WHEN** an end mark names an open skill
- **THEN** The innermost open run of that name ends at the mark's call, with `ended` `skill-end`, and every run still open inside it ends there too, with `ended` `rule`. An end mark naming no skill that is open, and none line 45 covers, changes nothing.

### Requirement: An unmarked skill's end

Lunamill SHALL behave as this line says: When a skill is unmarked, it ends at the first of the next `Bash` call that runs a `lunamill` command as in line 42, and the next skill that starts, with `ended` `rule`.

#### Scenario: An unmarked skill's end

- **WHEN** a skill is unmarked
- **THEN** It ends at the first of the next `Bash` call that runs a `lunamill` command as in line 42, and the next skill that starts, with `ended` `rule`.

### Requirement: An end mark after a rule

Lunamill SHALL behave as this line says: When an end mark names a skill whose latest run line 44 or an earlier end mark already ended, and no run of that name has started since, that run ends at this mark instead, with `ended` `skill-end`.

#### Scenario: An end mark after a rule

- **WHEN** an end mark names a skill whose latest run line 44 or an earlier end mark already ended, and no run of that name has started since
- **THEN** That run ends at this mark instead, with `ended` `skill-end`.

### Requirement: A skill's parent

Lunamill SHALL behave as this line says: When a skill starts while a marked skill is open, its `parent` is the innermost open marked skill's `run`. When a skill starts with no marked skill open, its `parent` is `null`, or the agent whose transcript holds the call.

#### Scenario: A skill's parent

- **WHEN** a skill starts
- **THEN** When a skill starts while a marked skill is open, its `parent` is the innermost open marked skill's `run`. When a skill starts with no marked skill open, its `parent` is `null`, or the agent whose transcript holds the call.

### Requirement: An agent's parent

Lunamill SHALL behave as this line says: When an agent starts, its `parent` is the innermost skill open in the transcript that holds its `Agent` call, marked or not, or that transcript's own agent run, or `null`.

#### Scenario: An agent's parent

- **WHEN** an agent starts
- **THEN** Its `parent` is the innermost skill open in the transcript that holds its `Agent` call, marked or not, or that transcript's own agent run, or `null`.

### Requirement: A typed skill ends unmarked ones

Lunamill SHALL behave as this line says: When a person types a skill as a slash command, every unmarked skill open ends at that entry, with `ended` `rule`. Marked skills stay open.

#### Scenario: A typed skill ends unmarked ones

- **WHEN** a person types a skill as a slash command
- **THEN** Every unmarked skill open ends at that entry, with `ended` `rule`. Marked skills stay open.

### Requirement: New work closes what is open

Lunamill SHALL behave as this line says: When a `Bash` call runs `lunamill ticket claim` or `lunamill ticket refining` as in line 42, the innermost skill open at that call has `parent` `null`, and every skill run that started before it and is still open ends at that skill's start, with `ended` `rule`. Runs that started after it, and agents, are left as they are.

#### Scenario: New work closes what is open

- **WHEN** a `Bash` call runs `lunamill ticket claim` or `lunamill ticket refining` as in line 42
- **THEN** The innermost skill open at that call has `parent` `null`, and every skill run that started before it and is still open ends at that skill's start, with `ended` `rule`. Runs that started after it, and agents, are left as they are.

### Requirement: A skill still open at a send

Lunamill SHALL behave as this line says: A send made by a command of line 14 or 15 sends no `run.ended` for a skill no line above has ended. `lunamill session-end` and the sweep end each such skill at the session's last entry, with `ended` `rule`.

#### Scenario: A skill still open at a send

- **WHEN** a send is made
- **THEN** A send made by a command of line 14 or 15 sends no `run.ended` for a skill no line above has ended. `lunamill session-end` and the sweep end each such skill at the session's last entry, with `ended` `rule`.

### Requirement: The cloud run's own skill

Lunamill SHALL behave as this line says: In a cloud run, when a build, answer, conflict, or dependency run's session first invokes `lunamill-build`, `lunamill-address-review`, `lunamill-resolve-conflicts`, or `lunamill-deps`, as its kind gives, that skill's run ends at the session's last entry, with `ended` `exact`, even when an end mark names it earlier. A review run sends no run for the session itself.

#### Scenario: The cloud run's own skill

- **WHEN** in a cloud run, a build, answer, conflict, or dependency run's session first invokes `lunamill-build`, `lunamill-address-review`, `lunamill-resolve-conflicts`, or `lunamill-deps`, as its kind gives
- **THEN** That skill's run ends at the session's last entry, with `ended` `exact`, even when an end mark names it earlier. A review run sends no run for the session itself.

### Requirement: The run events' schema

Lunamill SHALL behave as this line says: `validateEvent` accepts a `run.started` with a `run`, a `kind` of `skill` or `agent`, a `source` of `lunamill`, `repository`, `plugin`, `built-in`, or `personal`, a `parent` that is null or text, and a `name` or none, and a `run.ended` with a `run` and an `ended` of `exact`, `skill-end`, or `rule`. It refuses any other, and refuses an event of type `reviewer.run` or `review.round` as a type that is not valid.

#### Scenario: The run events' schema

- **WHEN** `validateEvent` checks a `run.started`, a `run.ended`, a `reviewer.run`, or a `review.round`
- **THEN** `validateEvent` accepts a `run.started` with a `run`, a `kind` of `skill` or `agent`, a `source` of `lunamill`, `repository`, `plugin`, `built-in`, or `personal`, a `parent` that is null or text, and a `name` or none, and a `run.ended` with a `run` and an `ended` of `exact`, `skill-end`, or `rule`. It refuses any other, and refuses an event of type `reviewer.run` or `review.round` as a type that is not valid.

### Requirement: Every event goes through emit

Lunamill SHALL behave as this line says: Every `session.request`, `run.started`, and `run.ended` a machine or a cloud run's Publish records goes through `emit`, and the file line 60 keeps holds the events as `emit` passed them. So the setting #153 builds, `telemetry.detail: stages`, leaves out every run and every request's agent in `emit` alone, whichever ticket is built first, and nothing here reads the setting.

#### Scenario: Every event goes through emit

- **WHEN** a machine or a cloud run's Publish records a `session.request`, `run.started`, or `run.ended`
- **THEN** Every `session.request`, `run.started`, and `run.ended` a machine or a cloud run's Publish records goes through `emit`, and the file line 60 keeps holds the events as `emit` passed them. So the setting #153 builds, `telemetry.detail: stages`, leaves out every run and every request's agent in `emit` alone, whichever ticket is built first, and nothing here reads the setting.

### Requirement: An end mark is read from its result

Lunamill SHALL behave as this line says: An end mark is a `Bash` tool call whose command holds the words `skill end` and whose result holds the line `ended NAME`, however the command is written: `node bin/lunamill.js skill end NAME`, a redirect after NAME, and a line after a here-document each count. NAME is read from that line, not from the command, and a result with several such lines is a mark for each.

#### Scenario: An end mark is read from its result

- **WHEN** a `Bash` tool call whose command holds the words `skill end` has a result that holds the line `ended NAME`
- **THEN** it is an end mark for NAME, however the command is written: `node bin/lunamill.js skill end NAME`, a redirect after NAME, and a line after a here-document each count. NAME is read from that line, not from the command, and a result with several such lines is a mark for each.

### Requirement: An end mark with no result

Lunamill SHALL behave as this line says: When the call's result is not in the transcript yet, or the call's input has `run_in_background` true, the call counts from its command alone, as before, and a redirect after NAME, such as `2>&1` or `>/dev/null`, does not stop it counting. NAME is then the word after `skill end`.

#### Scenario: An end mark with no result

- **WHEN** the call's result is not in the transcript yet, or the call's input has `run_in_background` true
- **THEN** the call counts from its command alone, and a redirect after NAME, such as `2>&1` or `>/dev/null`, does not stop it counting. NAME is then the word after `skill end`.

### Requirement: A call that only prints the line

Lunamill SHALL behave as this line says: A call whose command does not hold the words `skill end` is not an end mark, whatever its result holds.

#### Scenario: A call that only prints the line

- **WHEN** a `Bash` call's command does not hold the words `skill end`
- **THEN** it is not an end mark, whatever its result holds.
