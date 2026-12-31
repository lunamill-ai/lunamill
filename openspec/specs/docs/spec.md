# docs Specification

## Purpose

What the docs say about the scheduled poller, the poller's published image, and `lunamill pr uncovered`.

## Requirements

### Requirement: The builds page

Lunamill SHALL behave as this line says: When a reader opens `docs/cloud/builds-from-the-board.md`, "A scheduled poller" has no Planned mark and gives the cost per interval on a private repository and the 5 to 15 minute pickup, and `docs/cloud/hosting-the-poller.md` shows the image, its variables, and the optional one-line Dockerfile with the `.github/dependabot.yml` entry that keeps its version current.

#### Scenario: The builds page

- **WHEN** a reader opens `docs/cloud/builds-from-the-board.md`
- **THEN** "A scheduled poller" has no Planned mark and gives the cost per interval on a private repository and the 5 to 15 minute pickup, and `docs/cloud/hosting-the-poller.md` shows the image, its variables, and the optional one-line Dockerfile with the `.github/dependabot.yml` entry that keeps its version current.

### Requirement: The configuration page

Lunamill SHALL behave as this line says: `docs/reference/config/builds.md` gives `builds.poll-minutes` with its values and default, and drops the Planned mark and the refusal from `builds.trigger`'s `github-action`.

#### Scenario: The configuration page

- **WHEN** a reader opens `docs/reference/config/builds.md`
- **THEN** `docs/reference/config/builds.md` gives `builds.poll-minutes` with its values and default, and drops the Planned mark and the refusal from `builds.trigger`'s `github-action`.

### Requirement: The CLI page and what is built

Lunamill SHALL behave as this line says: `docs/reference/cli-internal.md` marks `lunamill poller --once` Built, and "What is built" in `docs/developing.md` says Working for the row #12 names.

#### Scenario: The CLI page and what is built

- **WHEN** a reader opens `docs/reference/cli-internal.md` or "What is built"
- **THEN** `docs/reference/cli-internal.md` marks `lunamill poller --once` Built, and "What is built" in `docs/developing.md` says Working for the row #12 names.

### Requirement: The CLI page lists pr uncovered

Lunamill SHALL behave as this line says: `docs/reference/cli-internal.md` lists `lunamill pr uncovered [BASE] [LCOV]` under "Pull requests", and says what it prints, what `MISS` and `PART` mean, and what `BASE` and `LCOV` are when left out.

#### Scenario: The CLI page lists pr uncovered

- **WHEN** a reader opens `docs/reference/cli-internal.md`
- **THEN** `docs/reference/cli-internal.md` lists `lunamill pr uncovered [BASE] [LCOV]` under "Pull requests", and says what it prints, what `MISS` and `PART` mean, and what `BASE` and `LCOV` are when left out.

### Requirement: The configuration page for version 2

Lunamill SHALL behave as this line says: the pages under `docs/reference/config/` documents `commands` and each key under it, `specs.check` with its default, and `plugins` by phase, saying for each role whether it takes a skill or an agent, one or a list, `files` or `labels`, and what is used when it is left out. Its example settings files are version 1.

#### Scenario: The configuration page for version 2

- **WHEN** the docs are read
- **THEN** the pages under `docs/reference/config/` documents `commands` and each key under it, `specs.check` with its default, and `plugins` by phase, saying for each role whether it takes a skill or an agent, one or a list, `files` or `labels`, and what is used when it is left out. Its example settings files are version 1.

### Requirement: The plugins page

Lunamill SHALL behave as this line says: `docs/concepts/plugins.md` has one table for each role giving when it is called, what it is handed, what it returns, and what happens next. It lists what a `refiner` must deliver, what a `prover` must report, that `test.reviewers` is the whole list, that a resolver is read from the default branch's copy, that reviewers still run after a builder, and that extra refinement questions go in a "Refining: this repository" section of `CLAUDE.md`.

#### Scenario: The plugins page

- **WHEN** a reader opens the docs
- **THEN** `docs/concepts/plugins.md` has one table for each role giving when it is called, what it is handed, what it returns, and what happens next. It lists what a `refiner` must deliver, what a `prover` must report, that `test.reviewers` is the whole list, that a resolver is read from the default branch's copy, that reviewers still run after a builder, and that extra refinement questions go in a "Refining: this repository" section of `CLAUDE.md`.

### Requirement: The CLI page's new commands

Lunamill SHALL behave as this line says: `docs/reference/cli.md` and `docs/reference/cli-internal.md` has rows for `lunamill gate`, `lunamill test-one`, `lunamill end-to-end`, `lunamill specs check`, and `lunamill default-branch`, and names `--check` in the `lunamill ticket refined` row.

#### Scenario: The CLI page's new commands

- **WHEN** a reader opens the docs
- **THEN** `docs/reference/cli.md` and `docs/reference/cli-internal.md` has rows for `lunamill gate`, `lunamill test-one`, `lunamill end-to-end`, `lunamill specs check`, and `lunamill default-branch`, and names `--check` in the `lunamill ticket refined` row.

### Requirement: No migrate row

Lunamill SHALL behave as this line says: "What is built" in `docs/developing.md` has no `lunamill migrate` row.

#### Scenario: No migrate row

- **WHEN** a reader opens the docs
- **THEN** "What is built" in `docs/developing.md` has no `lunamill migrate` row.

### Requirement: What a plugin can replace

Lunamill SHALL behave as this line says: "The order of the workflow is fixed" in `docs/about/design.md`, and the line of the same name in `docs/about/limitations.md`, say which steps a plugin can replace and that the states and their order still cannot change. `docs/about/limitations.md` no longer says a build assumes `main`, if it does anywhere.

#### Scenario: What a plugin can replace

- **WHEN** a reader opens the docs
- **THEN** "The order of the workflow is fixed" in `docs/about/design.md`, and the line of the same name in `docs/about/limitations.md`, say which steps a plugin can replace and that the states and their order still cannot change. `docs/about/limitations.md` no longer says a build assumes `main`, if it does anywhere.

### Requirement: The quick start names the gate

Lunamill SHALL behave as this line says: `docs/get-started/quick-start.md` tells a new user to set `commands.gate` before the first build.

#### Scenario: The quick start names the gate

- **WHEN** a reader opens the docs
- **THEN** `docs/get-started/quick-start.md` tells a new user to set `commands.gate` before the first build.

### Requirement: The presets docs

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The presets docs

- **WHEN** this ships
- **THEN** the pages under `docs/reference/config/` has a `presets` entry and says under "How the file works" that every command reads the lock, `docs/reference/cli.md` lists `lunamill preset add`, `remove`, `choices`, `choose`, `check`, and `changes`, `docs/maintain/updating.md` points preset updates to `docs/concepts/presets.md`, and `docs/reference/glossary.md` has "Preset". the pages under `docs/reference/config/` stops saying `plugins` needs no sync.

### Requirement: The private npm docs

Lunamill SHALL behave as this line says: When this ships, `docs/integrations/private-npm.md` has the section "Private npm packages", and no page marks a private preset's workflows _Planned_.

#### Scenario: The private npm docs

- **WHEN** this ships
- **THEN** `docs/integrations/private-npm.md` has the section "Private npm packages", and no page marks a private preset's workflows _Planned_.

### Requirement: The CLI page's branch commands

Lunamill SHALL behave as this line says: When a reader opens `docs/reference/cli-internal.md`, it lists `lunamill ticket branch N` under Tickets and `lunamill pr for-branch BRANCH` under Pull requests, and "Your repository's commands" in `docs/reference/cli.md` has rows for the four `lunamill specs` commands, `list`, `new N`, `check`, and `finish N`, the note after the table, and no `lunamill specs change-name N` row, as Proposed docs shows.

#### Scenario: The CLI page's branch commands

- **WHEN** a reader opens `docs/reference/cli-internal.md`
- **THEN** it lists `lunamill ticket branch N` under Tickets and `lunamill pr for-branch BRANCH` under Pull requests, and "Your repository's commands" in `docs/reference/cli.md` has rows for the four `lunamill specs` commands, `list`, `new N`, `check`, and `finish N`, the note after the table, and no `lunamill specs change-name N` row, as Proposed docs shows.

### Requirement: The updating and presets pages

Lunamill SHALL behave as this line says: When a reader opens "Writing a preset" in `docs/concepts/presets.md`, it names `code-host.branch-name` as a setting a preset can share.

#### Scenario: The updating and presets pages

- **WHEN** a reader opens "Writing a preset" in `docs/concepts/presets.md`
- **THEN** It names `code-host.branch-name` as a setting a preset can share.

### Requirement: No approvers setting in the docs

Lunamill SHALL behave as this line says: When a reader opens the pages under `docs/reference/config/`, it has no `approvers` section, and "What is built" in `docs/developing.md` has no row for it.

#### Scenario: No approvers setting in the docs

- **WHEN** a reader opens the pages under `docs/reference/config/`
- **THEN** it has no `approvers` section, and "What is built" in `docs/developing.md` has no row for it.

### Requirement: The glossary's approver

Lunamill SHALL behave as this line says: When a reader opens `docs/reference/glossary.md`, it defines an approver as a person whose account can write to the repository, and says the board's access decides who can approve a ticket for building.

#### Scenario: The glossary's approver

- **WHEN** a reader opens `docs/reference/glossary.md`
- **THEN** it defines an approver as a person whose account can write to the repository, and says the board's access decides who can approve a ticket for building.

### Requirement: The limitations page's approvers

Lunamill SHALL behave as this line says: When a reader opens `docs/about/limitations.md`, it no longer says Lunamill is written for one approver or that trust "rests on one account's login". It says who is an approver, and that review by teams, required reviewers for a folder, and a number of approvals are the code host's to enforce.

#### Scenario: The limitations page's approvers

- **WHEN** a reader opens `docs/about/limitations.md`
- **THEN** it no longer says Lunamill is written for one approver or that trust "rests on one account's login". It says who is an approver, and that review by teams, required reviewers for a folder, and a number of approvals are the code host's to enforce.

### Requirement: The existing-repo page's team

Lunamill SHALL behave as this line says: When a reader opens `docs/get-started/team.md`, it no longer says only the repository's owner is obeyed, and "A team" says anyone who can write to the repository is, with nothing to list.

#### Scenario: The existing-repo page's team

- **WHEN** a reader opens `docs/get-started/team.md`
- **THEN** it no longer says only the repository's owner is obeyed, and "A team" says anyone who can write to the repository is, with nothing to list.

### Requirement: The CLI page's approver commands

Lunamill SHALL behave as this line says: When a reader opens `docs/reference/cli-internal.md`, it has a row for `lunamill ticket answers N`, names `--from-approvers` in the `lunamill pr comments N` row, and says "an approver's review" in the `lunamill pr review-pending` row.

#### Scenario: The CLI page's approver commands

- **WHEN** a reader opens `docs/reference/cli-internal.md`
- **THEN** it has a row for `lunamill ticket answers N`, names `--from-approvers` in the `lunamill pr comments N` row, and says "an approver's review" in the `lunamill pr review-pending` row.

### Requirement: The builds page's agent account

Lunamill SHALL behave as this line says: When a reader opens `docs/cloud/cloud-builds.md`, under "Who it acts as" it says an agent account counts as an approver and that a session never takes a comment carrying Lunamill's mark as an instruction.

#### Scenario: The builds page's agent account

- **WHEN** a reader opens `docs/cloud/cloud-builds.md`
- **THEN** under "Who it acts as" it says an agent account counts as an approver and that a session never takes a comment carrying Lunamill's mark as an instruction.

### Requirement: The setup page's spec tool question

Lunamill SHALL behave as this line says: When a reader opens `docs/get-started/repository.md`, "Run `lunamill init`" shows the spec tool question and says init skips either question the settings or a preset answer.

#### Scenario: The setup page's spec tool question

- **WHEN** a reader opens `docs/get-started/repository.md`
- **THEN** "Run `lunamill init`" shows the spec tool question and says init skips either question the settings or a preset answer.

### Requirement: The developing page's spec tools

Lunamill SHALL behave as this line says: When a reader opens `docs/developing.md`, its "What is built" table has the row "Another spec tool, such as Spec Kit", "Not planned. An adapter under `src/specs/` adds one".

#### Scenario: The developing page's spec tools

- **WHEN** a reader opens `docs/developing.md`
- **THEN** its "What is built" table has the row "Another spec tool, such as Spec Kit", "Not planned. An adapter under `src/specs/` adds one".

### Requirement: Adding a spec tool

Lunamill SHALL behave as this line says: When a reader opens `docs/developing.md`, it has a section "Adding a spec tool", beside "Adding a ticket system", with the table of what an adapter gives from Proposed docs §5.

#### Scenario: Adding a spec tool

- **WHEN** a reader opens `docs/developing.md`
- **THEN** it has a section "Adding a spec tool", beside "Adding a ticket system", with the table of what an adapter gives from Proposed docs §5.

### Requirement: Label settings and the shortest file in the docs

Lunamill SHALL behave as this line says: When the docs are read, the pages under `docs/reference/config/` document `tickets.labels` and `code-host.labels`, and "The shortest file" shows `version`, `repository`, `code-host.branch-name`, and `commands.gate`, and, with a board, `tickets.board` and all six `tickets.columns`.

#### Scenario: Label settings and the shortest file in the docs

- **WHEN** the docs are read
- **THEN** The pages under `docs/reference/config/` document `tickets.labels` and `code-host.labels`, and "The shortest file" shows `version`, `repository`, `code-host.branch-name`, and `commands.gate`, and, with a board, `tickets.board` and all six `tickets.columns`.

### Requirement: No docs page names the old pull request labels

Lunamill SHALL behave as this line says: No page under `docs/` or `README.md` names `merge: automatic`, `merge: manual`, or `verdict: override`; each names `merge-automatic`, `merge-manual`, or `verdict-override`.

#### Scenario: No docs page names the old pull request labels

- **WHEN** the docs are read
- **THEN** No page under `docs/` or `README.md` names `merge: automatic`, `merge: manual`, or `verdict: override`; each names `merge-automatic`, `merge-manual`, or `verdict-override`.

### Requirement: The other pages and one install

Lunamill SHALL behave as this line says: When a reader opens the docs, no page tells a reader to install Lunamill in a repository or to run `npm ci` for it.

#### Scenario: The other pages and one install

- **WHEN** a reader opens the docs
- **THEN** No page tells a reader to install Lunamill in a repository or to run `npm ci` for it.

### Requirement: The other pages and the App

Lunamill SHALL behave as this line says: When a reader opens the docs, no page tells a reader to install Claude's GitHub App, or says a token from a GitHub App is not supported.

#### Scenario: The other pages and the App

- **WHEN** a reader opens the docs
- **THEN** No page tells a reader to install Claude's GitHub App, or says a token from a GitHub App is not supported.

### Requirement: The pages on a run in the cloud

Lunamill SHALL behave as this line says: When a reader opens the docs, `docs/security/cloud-runs.md` says what a run in the cloud is, its three jobs and what each holds, with a diagram of it.

#### Scenario: The pages on a run in the cloud

- **WHEN** a reader opens the docs
- **THEN** `docs/security/cloud-runs.md` says what a run in the cloud is, its three jobs and what each holds, with a diagram of it.

### Requirement: The docs on an organization's branch names

Lunamill SHALL behave as this line says: When this ships, `docs/get-started/organization.md` says that `lunamill init --org` asks how a build names its branch and that the preset holds the answer, and the `branch-name` entry in the pages under `docs/reference/config/` says the same beside `lunamill init`.

#### Scenario: The docs on an organization's branch names

- **WHEN** this ships
- **THEN** `docs/get-started/organization.md` says that `lunamill init --org` asks how a build names its branch and that the preset holds the answer, and the `branch-name` entry in the pages under `docs/reference/config/` says the same beside `lunamill init`.

### Requirement: The existing-repo page's ticket fields

Lunamill SHALL behave as this line says: When a reader opens "Your tickets already have fields" in `docs/workflow/board.md`, no page says init stops when it can't use the coding agent's answer about ticket fields.

#### Scenario: The existing-repo page's ticket fields

- **WHEN** a reader opens "Your tickets already have fields" in `docs/workflow/board.md`
- **THEN** No page says init stops when it can't use the coding agent's answer about ticket fields.

### Requirement: The existing-repo page's monorepo section

Lunamill SHALL behave as this line says: When the docs are read, `docs/get-started/monorepo.md` is the page for several packages in one repository, and its first sentence names them.

#### Scenario: The existing-repo page's monorepo section

- **WHEN** the docs are read
- **THEN** `docs/get-started/monorepo.md` is the page for several packages in one repository, and its first sentence names them.

### Requirement: The configuration page's commands for some folders

Lunamill SHALL behave as this line says: When the docs are read, `docs/reference/cli.md` lists `lunamill coverage`, `lunamill relock`, and `lunamill before-cloud-session`.

#### Scenario: The configuration page's commands for some folders

- **WHEN** the docs are read
- **THEN** `docs/reference/cli.md` lists `lunamill coverage`, `lunamill relock`, and `lunamill before-cloud-session`.

### Requirement: The credentials policy docs

Lunamill SHALL behave as this line says: When the docs are read, The `merge.approval-policies` entry under `docs/reference/config/` says Lunamill adds one policy of its own, `credentials`, which `off: true` turns off, and `docs/reviews/credentials-policy.md` gives the widened rule's measured counts.

#### Scenario: The credentials policy docs

- **WHEN** the docs are read
- **THEN** The `merge.approval-policies` entry under `docs/reference/config/` says Lunamill adds one policy of its own, `credentials`, which `off: true` turns off, and `docs/reviews/credentials-policy.md` gives the widened rule's measured counts.

### Requirement: A printed docs address

Lunamill SHALL behave as this line says: When a command prints the address of a docs page, it is `https://github.com/lunamill-ai/lunamill/blob/vVERSION/docs/PAGE`, or `/blob/main/` for a version that is not a release.

#### Scenario: A printed docs address

- **WHEN** a command prints the address of a docs page
- **THEN** it is `https://github.com/lunamill-ai/lunamill/blob/vVERSION/docs/PAGE`, or `/blob/main/` for a version that is not a release.

### Requirement: The example settings files

Lunamill SHALL behave as this line says: When the docs are read, every example settings file under `docs/` says `version: 1`.

#### Scenario: The example settings files

- **WHEN** the docs are read
- **THEN** Every example settings file under `docs/` says `version: 1`.

### Requirement: The settings pages follow the keys

Lunamill SHALL behave as this line says: When the docs are read, the settings pages are as ticket 170's Proposed docs §7 gives them, `auto-merge.md`, `approval-policies.md`, and `session-minutes.md` are gone, and every other page changes by the rules in its §8.

#### Scenario: The settings pages follow the keys

- **WHEN** the docs are read
- **THEN** the settings pages are as ticket 170's Proposed docs §7 gives them, `auto-merge.md`, `approval-policies.md`, and `session-minutes.md` are gone, and every other page changes by the rules in its §8.

### Requirement: No page names an old name

Lunamill SHALL behave as this line says: When a page under `docs/`, `docs/developing.md` included, or `README.md` has an old name in backticks, alone or before a `.` or `[`, or as a YAML key at a line's start, or has `lunamill build-setup`, a docs test fails. The words §8 keeps never match.

#### Scenario: No page names an old name

- **WHEN** a page under `docs/`, `docs/developing.md` included, or `README.md` has an old name in backticks, alone or before a `.` or `[`, or as a YAML key at a line's start, or has `lunamill build-setup`
- **THEN** a docs test fails. The words §8 keeps never match.

### Requirement: Where a setting goes

Lunamill SHALL behave as this line says: When `docs/developing.md` is read, "Writing for Lunamill" has the rule for where a setting goes.

#### Scenario: Where a setting goes

- **WHEN** `docs/developing.md` is read
- **THEN** "Writing for Lunamill" has the rule for where a setting goes.

### Requirement: No old paths in the docs

Lunamill SHALL behave as this line says: When a page under `docs/` or `README.md` names one of Lunamill's files, it names the `.lunamill/` path; an old `.claude/` path appears only in the section "Lunamill's files moved in 0.2.0" of `docs/maintain/updating.md`, which names each beside its new path, and inside a quoted line an older Lunamill prints in that page's "When something goes wrong" table.

#### Scenario: No old paths in the docs

- **WHEN** a page under `docs/` or `README.md` names one of Lunamill's files
- **THEN** It names the `.lunamill/` path; an old `.claude/` path appears only in the section "Lunamill's files moved in 0.2.0" of `docs/maintain/updating.md`, which names each beside its new path, and inside a quoted line an older Lunamill prints in that page's "When something goes wrong" table.

### Requirement: The config reference

Lunamill SHALL behave as this line says: When a page links the reference of Lunamill's keys, it links a page under `docs/reference/config/`, and the docs tests and the `docs-writing` skill name `docs/reference/config/`.

#### Scenario: The config reference

- **WHEN** a page links the reference of Lunamill's keys
- **THEN** It links a page under `docs/reference/config/`, and the docs tests and the `docs-writing` skill name `docs/reference/config/`.

### Requirement: The pages on the move

Lunamill SHALL behave as this line says: When a reader opens `docs/maintain/updating.md`, it has the section "Lunamill's files moved in 0.2.0" and the two rows for an older Lunamill's messages, and `docs/concepts/README.md` has "Where Lunamill's files are".

#### Scenario: The pages on the move

- **WHEN** a reader opens `docs/maintain/updating.md`
- **THEN** It has the section "Lunamill's files moved in 0.2.0" and the two rows for an older Lunamill's messages, and `docs/concepts/README.md` has "Where Lunamill's files are".

### Requirement: The install page and the pages around it

Lunamill SHALL behave as this line says: When this ships, `docs/get-started/install.md` is the page under "The install page" in Proposed docs, and each other page under "The other pages that change" reads as that list says.

#### Scenario: The install page and the pages around it

- **WHEN** this ships
- **THEN** `docs/get-started/install.md` is the page under "The install page" in Proposed docs, and each other page under "The other pages that change" reads as that list says.

### Requirement: No page gives the npm install

Lunamill SHALL behave as this line says: No page under `docs/`, nor `README.md`, names `npm install -g @lunamill-ai/lunamill`, except `docs/get-started/install.md`'s `npm uninstall -g @lunamill-ai/lunamill` for a machine that installed with npm.

#### Scenario: No page gives the npm install

- **WHEN** a reader opens the docs
- **THEN** No page under `docs/`, nor `README.md`, names `npm install -g @lunamill-ai/lunamill`, except `docs/get-started/install.md`'s `npm uninstall -g @lunamill-ai/lunamill` for a machine that installed with npm.

### Requirement: The pages that link Node's download

Lunamill SHALL behave as this line says: The only pages that link Node's download page are `docs/get-started/install.md`, the pages under `docs/integrations/` for a tool that needs Node, and `docs/developing.md`.

#### Scenario: The pages that link Node's download

- **WHEN** a reader opens the docs
- **THEN** The only pages that link Node's download page are `docs/get-started/install.md`, the pages under `docs/integrations/` for a tool that needs Node, and `docs/developing.md`.

### Requirement: The platforms Lunamill runs on

Lunamill SHALL behave as this line says: `docs/about/limitations.md` says Lunamill runs on macOS and Linux, and on Windows only through WSL, and "What is built" in `docs/developing.md` has a row for the single file, working. Neither page says a native Windows build is planned.

#### Scenario: The platforms Lunamill runs on

- **WHEN** a reader opens `docs/about/limitations.md` or "What is built"
- **THEN** `docs/about/limitations.md` says Lunamill runs on macOS and Linux, and on Windows only through WSL, and "What is built" in `docs/developing.md` has a row for the single file, working. Neither page says a native Windows build is planned.

### Requirement: The refine page and several tickets

Lunamill SHALL behave as this line says: `docs/workflow/refine.md` has the section "Several tickets at once", as `## Proposed docs` gives it.

#### Scenario: The refine page and several tickets

- **WHEN** `docs/workflow/refine.md` is read
- **THEN** `docs/workflow/refine.md` has the section "Several tickets at once", as `## Proposed docs` gives it.

### Requirement: The reference pages and several tickets

Lunamill SHALL behave as this line says: `docs/reference/cli-internal.md` has a row for `lunamill ticket next COUNT`, and its `lunamill ticket refining` row says it takes several keys. `docs/reference/skills.md` lists `lunamill-ticket-reader` among the built-in agents.

#### Scenario: The reference pages and several tickets

- **WHEN** `docs/reference/cli-internal.md` and `docs/reference/skills.md` are read
- **THEN** `docs/reference/cli-internal.md` has a row for `lunamill ticket next COUNT`, and its `lunamill ticket refining` row says it takes several keys. `docs/reference/skills.md` lists `lunamill-ticket-reader` among the built-in agents.

### Requirement: The docs on signed update commits

Lunamill SHALL behave as this line says: When a reader opens `docs/integrations/github.md`, "Signed commits on Lunamill's updates" says that in an organization there is nothing to set up, since the App makes each update's commit on GitHub, which signs it, and that on a personal account an update is unsigned without a key, and a rule that requires signed commits then blocks it, and no page says an organization's App can't sign.

#### Scenario: The docs on signed update commits

- **WHEN** a reader opens `docs/integrations/github.md`
- **THEN** "Signed commits on Lunamill's updates" says that in an organization there is nothing to set up, since the App makes each update's commit on GitHub, which signs it, and that on a personal account an update is unsigned without a key, and a rule that requires signed commits then blocks it, and no page says an organization's App can't sign.

### Requirement: The updating and organization pages on signed commits

Lunamill SHALL behave as this line says: When a reader opens `docs/maintain/updating.md`, "When something goes wrong" has a row for an update's pull request that can't merge because its commits must have verified signatures, and `docs/integrations/github-organizations.md` says an update's commit is signed by GitHub.

#### Scenario: The updating and organization pages on signed commits

- **WHEN** a reader opens `docs/maintain/updating.md`
- **THEN** "When something goes wrong" has a row for an update's pull request that can't merge because its commits must have verified signatures, and `docs/integrations/github-organizations.md` says an update's commit is signed by GitHub.

### Requirement: The page on hosting the poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The page on hosting the poller

- **WHEN** a reader opens `docs/cloud/hosting-the-poller.md`
- **THEN** it is the page "7. The docs page" in issue #212 gives, with the image's version current, and every link to its old heading "Hosting the poller: `own-server`" goes to "For one repository" or "On a host that builds its own image".

### Requirement: The section on a key for a poller you host

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The section on a key for a poller you host

- **WHEN** a reader opens `docs/integrations/github-organizations.md`
- **THEN** "Tokens and secrets" holds the section "8." in issue #212 gives.

### Requirement: The other pages on the hosted poller

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The other pages on the hosted poller

- **WHEN** a reader opens a page "5. The docs pages that change" in issue #212 names
- **THEN** it says what that list gives for it, and no page says a poller you host serves one repository only, or names `LUNAMILL_REPOSITORY`.

### Requirement: The docs on a cloud build's commits

Lunamill SHALL behave as this line says: When a reader opens the six pages under "The docs that change", each says what is given there, and no page says that a build's commits in an organization are unsigned, or that an organization has something to turn on for it.

#### Scenario: The docs on a cloud build's commits

- **WHEN** a reader opens the six pages under "The docs that change"
- **THEN** each says what is given there, and no page says that a build's commits in an organization are unsigned, or that an organization has something to turn on for it.

### Requirement: The usage pages on signing in and pausing

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The usage pages on signing in and pausing

- **WHEN** the docs are read
- **THEN** `docs/usage/README.md`, `docs/usage/what-is-sent.md`, `docs/usage/commands.md`, and `docs/developing.md` read as "The docs lines that change" in ticket 230 gives them, and no page says signing in, or the end of a pause, sends the last 30 days.

### Requirement: Where the docs say how to delete usage

Lunamill SHALL behave as this line says: `docs/usage/dashboard.md` has a section "Delete what was sent", after "Keys", with the text under "Proposed docs" in the builder's notes.

#### Scenario: Where the docs say how to delete usage

- **WHEN** a reader opens `docs/usage/dashboard.md`
- **THEN** `docs/usage/dashboard.md` has a section "Delete what was sent", after "Keys", with the text under "Proposed docs" in the builder's notes.

### Requirement: What was sent stays until it is deleted

Lunamill SHALL behave as this line says: `docs/usage/README.md`, `docs/usage/what-is-sent.md`, and the Keys section of `docs/usage/dashboard.md` each say what was sent stays until it is deleted, in one sentence that links to that section.

#### Scenario: What was sent stays until it is deleted

- **WHEN** a reader opens `docs/usage/README.md`, `docs/usage/what-is-sent.md`, or the Keys section of `docs/usage/dashboard.md`
- **THEN** `docs/usage/README.md`, `docs/usage/what-is-sent.md`, and the Keys section of `docs/usage/dashboard.md` each say what was sent stays until it is deleted, in one sentence that links to that section.

### Requirement: Sending what a deletion covers

Lunamill SHALL behave as this line says: `docs/usage/cloud-builds.md`, where it says how to send a repository's past, says that what is dated before the dashboard's usage was last deleted isn't taken again.

#### Scenario: Sending what a deletion covers

- **WHEN** a reader opens `docs/usage/cloud-builds.md`
- **THEN** `docs/usage/cloud-builds.md`, where it says how to send a repository's past, says that what is dated before the dashboard's usage was last deleted isn't taken again.

### Requirement: The telemetry model on deleted events

Lunamill SHALL behave as this line says: `packages/telemetry/MODEL.md` no longer says stored events are never deleted: L5 says a dashboard's events are deleted only all at once, with every rollup made from them.

#### Scenario: The telemetry model on deleted events

- **WHEN** a reader opens `packages/telemetry/MODEL.md`
- **THEN** `packages/telemetry/MODEL.md` no longer says stored events are never deleted: L5 says a dashboard's events are deleted only all at once, with every rollup made from them.

### Requirement: The telemetry key's page

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The telemetry key's page

- **WHEN** the docs are read
- **THEN** `docs/reference/config/` also holds `telemetry.md`: its title is `` `telemetry` ``, its third line is `_Early access: app.lunamill.ai is invite-only for now._`, and it is laid out as `pr-review.md` is: one entry, `telemetry`, whose table gives `enabled` and `detail` with each one's default.

### Requirement: The other pages on the telemetry key

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The other pages on the telemetry key

- **WHEN** the docs are read
- **THEN** `docs/usage/README.md`, `docs/usage/commands.md`, `docs/usage/what-is-sent.md`, and "What is built" in `docs/developing.md` say what "The other docs pages that change" in ticket 153 gives them, `docs/usage/README.md` also says when the setting takes effect, `docs/usage/what-is-sent.md` also says what is still sent while it is `false` or `stages`, and no page marks the repository's setting _Planned_. `docs/reference/config/README.md` lists `telemetry` under "Every key", marked "Early access". The sentence of `docs/usage/README.md` that lists what Lunamill keeps about each session on a machine ends "when it started, and whether it ran paused, in a repository that turned usage reporting off, or in one that sends no skill or agent names."

### Requirement: The status page on a draft left for you

Lunamill SHALL behave as this line says: `docs/workflow/status.md`, under **Waiting on you**, says a session left its pull request a draft for you to mark ready, that the line under such a ticket says `draft`, and that for the others the ticket's last comment says which. It no longer says only a build in the cloud leaves one.

#### Scenario: The status page on a draft left for you

- **WHEN** a reader opens `docs/workflow/status.md`
- **THEN** `docs/workflow/status.md`, under **Waiting on you**, says a session left its pull request a draft for you to mark ready, that the line under such a ticket says `draft`, and that for the others the ticket's last comment says which. It no longer says only a build in the cloud leaves one.

### Requirement: The rows for pr draft and pr open

Lunamill SHALL behave as this line says: `docs/reference/cli-internal.md`, under "Pull requests", has a row for `lunamill pr draft N` right after the row for `lunamill pr ready N`, which says it leaves a draft for its owner to mark ready, so its ticket shows "Waiting on you". Its row for `lunamill pr open` says `--draft` leaves the pull request for its owner to mark ready.

#### Scenario: The rows for pr draft and pr open

- **WHEN** a reader opens `docs/reference/cli-internal.md`
- **THEN** `docs/reference/cli-internal.md`, under "Pull requests", has a row for `lunamill pr draft N` right after the row for `lunamill pr ready N`, which says it leaves a draft for its owner to mark ready, so its ticket shows "Waiting on you". Its row for `lunamill pr open` says `--draft` leaves the pull request for its owner to mark ready.
