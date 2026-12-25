# Proposal

From [lunamill-ai/lunamill.ai#88](https://github.com/lunamill-ai/lunamill.ai/issues/88). This repository builds its `docs` capability; deleting, the Settings page, and the privacy page are built in lunamill-ai/lunamill.ai, which merges first.

### What and why

Someone who sends their usage to lunamill.ai can't have it deleted. `lunamill logout` and revoking a key stop new events, and what was already sent stays. Nothing in the app deletes a workspace's events, and the site has no address to write to.

The usage reporting docs (lunamill-ai/lunamill#147) say plainly that it can't be deleted yet. Someone deciding whether to let their company send its usage looks for this, and it may be the reason they say no.

### Done when

- A person can have everything their workspace sent deleted, and is told when it is done.
- The deleted usage no longer shows on the dashboard, in totals and tables included.
- It doesn't come back by itself (see below).
- The usage reporting docs say how, in place of saying it can't be done.

### Open questions for refinement

- Whether a person does it themselves on the dashboard, or asks and someone does it.
- Whether it deletes only the usage, or the account, its keys, and the workspace too.
- Whether one repository's or one machine's usage can be deleted alone.
- How a deleted repository's usage stays gone: with a key still stored, the Report job sends the last 14 days of a repository's pull requests again each day.
- How long backups keep what was deleted, and what the docs say about it.

### Where

- `packages/db/migrations/`: the tables that hold a workspace's events and the totals made from them
- `apps/app`: the dashboard, where keys are revoked today

### Decisions

- The docs say it can't be deleted yet, and this ticket is how it becomes possible (owner, 2026-12-24).
- It is in the backlog and does not hold the launch, lunamill-ai/lunamill#160.

- People delete usage themselves, on the dashboard. Nobody writes to Lunamill to ask: the site has no private address, and each request would be SQL run by hand.
- Deleting removes usage only. The account, its sign-in, its machines' keys, and its organizations stay. Deleting an account is not part of this ticket.
- Each dashboard is deleted by whoever owns it: a person deletes their own, and only an owner of the organization on GitHub deletes an organization's shared dashboard. An employee can't take their part of the company's record away.
- Deleting one dashboard never changes another. A person deleting their own leaves what they shared on an organization's, and an owner deleting an organization's leaves each member's own copy.
- Usage from builds in the cloud is on the dashboard of whoever confirmed their code, with a copy on the organization's when the repository is the organization's and that person has joined its dashboard. Each copy goes with its own dashboard.
- A dashboard is deleted whole: not one machine, one key, or one repository alone.
- Deleted usage stays gone because the dashboard keeps the moment of its latest deletion, and nothing dated before it is kept when it arrives later. Keys stay active, so machines and builds in the cloud keep sending new usage. This is what stops the daily Report job from bringing old pull requests back.
- It lives on a new Settings page, and nobody sees a link or a button they can't use: an organization's member who isn't an owner has no Settings there.
- An owner is whoever GitHub said owns the organization, in an answer at most 10 minutes old when they delete. Where GitHub's answer leaves that out, they are not an owner. An organization GitHub withholds until its owner signs in to its single sign-on keeps what GitHub last said, so its owner still sees Settings and is asked to sign in there before deleting.
- "Told when it is done": the deletion finishes before the page answers, and Settings then shows when it was done, and on an organization's, by whom. Nobody is emailed: Lunamill holds no address.
- Members are not told when an owner empties an organization's dashboard (owner, 2026-12-25).
- Backups: DigitalOcean keeps each daily backup for 7 days, so the pages say a copy lasts 7 more days.
- Lunamill now stores whether GitHub says a person owns an organization they joined. The privacy page lists it.
- The docs change in lunamill-ai/lunamill merges after this repository's, so the docs never describe a button that isn't live. No open issue blocks this one or waits on it.
- No owner-only step: no new key, secret, or setting.

### No longer

- Any docs page says there is no way to have usage deleted.
