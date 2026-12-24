# Proposal

From [lunamill-ai/lunamill#147](https://github.com/lunamill-ai/lunamill/issues/147), whose "Proposed docs" holds the approved pages.

## Why

Usage reporting sends to lunamill.ai: an account, a key per machine, the
events a command sends, and a dashboard of build costs. None of it is
documented yet. Once it's announced, a user needs one place that says what it
does, what it sends, and how to turn it on or off.

**Build as early access.** Usage reporting is invite-only: lunamill.ai refuses
any account it hasn't let in. The pages show in the docs menu now, marked as
early access. The commands stay out of `--help` until the launch, #160, which
also opens sign-ups.

## What Changes

- Five pages in a new folder, `docs/usage/`: usage reporting, what is sent,
  usage from builds in the cloud, the dashboard, and the commands.
- A mention, marked early access, on three pages already in the menu.
- A test that compares the page on what is sent with the schema.
- `lunamill remove` names the keys usage reporting sends with.

## Decisions

- **Before the launch, the pages show in the docs menu and the search, marked "Early access".** #160 takes the badge and the line under each title off.
- **Two repositories, and lunamill-ai/lunamill.ai merges first.** The other way round, every build of the site fails until its change merges.
- **The pages are a section of their own,** "Usage reporting", after "In the cloud", in `docs/usage/`.
- **Page 1 says that signing in also sends the last 30 days,** and that a pause only puts sending off. #230 changes that, and takes out what stops being true.
- **The pages say that what was sent can't be deleted yet,** and give no address.
- **The dashboard's page has a row for each of its pages, and names no tile or column,** so it goes stale only when a page is added or removed.
- **This ticket changes one command.** `lunamill remove` names the keys among what is left by hand, which the owner asked for on the pull request.
- **The page is checked against the schema by a test.** `packages/telemetry/src/schema.mts` exports the names of its fields for it, which changes nothing that is sent.
