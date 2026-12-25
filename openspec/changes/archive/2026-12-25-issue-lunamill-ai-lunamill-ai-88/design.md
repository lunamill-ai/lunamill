# Design

## Where it goes

In lunamill-ai/lunamill.ai:

- `packages/db/migrations/015_usage_deletion.sql`: `workspaces` gains `usage_deleted_at timestamptz` and `usage_deleted_by uuid REFERENCES accounts(id)`. `raw_events` gets a trigger function of its own that refuses every UPDATE, and refuses a DELETE unless the transaction set `lunamill.deleting_usage` to `on`. Its message keeps the words "append-only", which `db.test.ts` expects. `audit_log` keeps `raw_events_append_only()` as it is. `lunamill_app` gets no DELETE on `raw_events`, so the setting alone lets a tenant delete nothing. No rollups version change: nothing in `apply` changes.
- `packages/db/src/deletion.ts` (new, exported from `index.ts`): `deleteUsage(db, workspaceId, accountId, at)` and `usageHeld(db, workspaceId)`. Deleting runs as the tables' owner in `db.tx`, as sign-in and joining do, since a tenant may not delete raw events.
- `packages/db/src/rollup.ts`: export `ROLLUPS`, so deleting empties the same tables a rebuild does.
- `packages/db/src/ingest.ts`, `store`: skip events dated before the workspace's `usage_deleted_at`. Both of its callers, the sender's own workspace and each shared one, get it.
- `packages/db/src/organizations.ts`: `copyPastEvents` skips the same events for the organization's workspace. `GitHubOrganization` gains `owner: boolean`; `confirmOrganizations` and `joinOrganization` write `memberships.role`, `owner` or `member`, which the column's check already allows.
- `packages/db/src/accounts.ts`: `Organization` gains `owner: boolean`, read from `memberships.role`.
- `apps/app/src/github.ts`: `organizationsFor` also reads which organizations the person owns, and sets `owner` on each. This is the code "Small changes: this repository" names as building what is sent to an outside service.
- `apps/app/src/address.ts`: a `settings` view at `/settings`, taking `org`, `period`, and a new `delete` value in `State`, as `machines` takes `revoke`.
- `apps/app/src/views/settings.ts` (new): the page, following `views/machines.ts`: `titleRow`, one `section`, and the two-step `form.confirm` Revoke uses.
- `apps/app/src/pages.ts`: the menu entry and its icon, shown by the same kind of filter that hides Admin; `dashboardMenu` links as line 15 says; `form.confirm` wraps. A page with no `org` in its state, such as Admin, shows the link by whether the person can delete `firstDashboard`, which is what `/settings` with no `org` opens.
- `apps/app/src/server.ts`: `/settings` in the route names for tracing, the GET, and POST `/settings/delete`, beside the key revoke. The GET goes through `open()`, as the usage views do, which brings the day-old check, the pending `copyPastEvents`, and the page for an organization not joined. `offerFields`, `offerMac`, and `offered` carry `owner`, signed with the rest: unsigned, anyone could join as an owner.
- `apps/app/src/zone.ts`: a date with its year, `Dec 25, 2026`, and a clock time, `3:04 PM`, built from `toWall` as `shortDate` is. `Intl` puts a narrow no-break space before PM, so don't take its string.
- `apps/app/tests/harness.ts`: the fake GitHub answers `/user/memberships/orgs`.
- `apps/app/tests/e2e/serve.ts` and `scripts/dev-stack.ts`: the signed-in admin owns every organization there; the teammates own none.
- `apps/site/app/routes/privacy.tsx`: lines 35 to 38.

In lunamill-ai/lunamill, docs only: `docs/usage/dashboard.md`, `docs/usage/README.md`, `docs/usage/what-is-sent.md`, `docs/usage/cloud-builds.md`, and `packages/telemetry/MODEL.md`. That repository's `CLAUDE.md` says how a docs page is written (`docs-writing`) and read (`docs-reader`). lunamill.ai's copy of `packages/telemetry` picks `MODEL.md` up at its next `scripts/sync-telemetry.sh`, not in this ticket.

## Contracts

- **The deletion, in one transaction, in this order:** take the usage lock exclusively; `set_config('lunamill.deleting_usage', 'on', true)`; set `usage_deleted_at = at` and `usage_deleted_by`; delete the workspace's `event_queue` rows, then its `raw_events`, then its rows in each table of `ROLLUPS`. The queue goes first: its rows reference `raw_events`, and waiting on one the worker holds lets that event's rollup rows commit before they are deleted.
- **Every DELETE names `workspace_id = $1`.** The transaction runs as the owner, which row-level security does not bind, so a statement without it deletes every workspace's rows.
- **The usage lock:** `pg_advisory_xact_lock(hashtext('lunamill.usage.' || workspace id))` for a deletion, and `pg_advisory_xact_lock_shared` of the same key in `store` and in `copyPastEvents` before they read `usage_deleted_at`. A send in flight then finishes before the deletion starts, and a later one sees the new moment. `lockShared` stays as it is; where both are taken, `lockShared` is first.
- **What is kept:** an event whose `at` is at or after `usage_deleted_at`, or any event when it is null. A skipped event is left out of the insert, so `ingest` counts it in `duplicates` with no other change, and the CLI marks it taken.
- **`usageHeld`** returns the earliest `at` in the workspace's `raw_events` or null (one read of `raw_events_workspace_at`), `usage_deleted_at`, and the login of `usage_deleted_by`.
- **Addresses:** `GET /settings`, with `org` as other views take it and `delete=1` for the question. `POST /settings/delete` with `csrf` and `org`, answered with a redirect to Settings on the same dashboard. The form always sends `org`, `.own` for one's own, also for someone who has joined no organization. A post whose `org` is missing or names no dashboard they can delete is Not found: it never falls back to another dashboard, as `anyDashboard` does.
- **GitHub:** `GET https://api.github.com/user/memberships/orgs?state=active&per_page=100`, with the token and headers `/user/orgs` is read with, following `Link` the same way. Each entry has `role`, where `admin` is an owner, and `organization.id`. `/user/orgs` stays what says which organizations the person is in.
- **How fresh:** `Organization.checkedAt` within 10 minutes of now, for line 27's click and line 28's press. Older sends them to `askPath` with the question's address as `next`.
- **Copy:** the strings in lines 18 to 25 and 35 to 38, as written.
- No environment variable, no analytics event, and no change to the telemetry schema.

## States

For a dashboard and its viewer, Settings is one of:

- **Not theirs:** an organization's they joined and don't own. No link, and Not found.
- **Empty:** no usage, never deleted. One sentence.
- **Deleted:** no usage, deleted before. The sentence and the note.
- **Holding:** usage, with the note when it was deleted before. Delete usage shows.
- **Asking:** Holding, with `delete=1`. The question shows.

Delete usage moves Holding to Asking, through GitHub when the owner's confirmation is old. Cancel moves it back. The red button moves Asking to Deleted. New usage moves Deleted to Holding.

## Edge cases

- A queue row the worker gave up on, at `MAX_ATTEMPTS`, is deleted with the rest.
- A pull request opened before a deletion and merged after it arrives with no opening. `cycle.ts` already leaves such a pull request out of cycle times; check the pages draw it.
- A window or a stretch of working time that began before a deletion and ended after it is kept, by its `at`.
- A second press of the red button, or a post made by hand to a dashboard with no usage, deletes nothing more and moves the moment to now.
- A person removed from an organization, or one whose dashboard is suspended, no longer has it among their organizations: its Settings is the page of line 17, and a post to it is Not found.
- An organization GitHub withholds for single sign-on keeps its `role` and its old `checked_at`, since `confirmOrganizations` leaves its row alone. `signOnPage` is what its owner gets.
- A join form drawn before the deploy has no `owner` in its signature, so it is Refused, with the link to start again.
- The username in line 25 is read by the account's id, so it shows for someone who has since left the organization.
- The longest organization name wraps in the heading, the sentences, and the question.
- The migration runs before each deploy, so the old app and API run against the new columns for a moment: both are null, and nothing reads them yet.

## Risks and rollback

- **A deletion that reaches another workspace.** A DELETE with no `workspace_id` runs as the owner. Task 1.2's test fails on it. Recovery is DigitalOcean's backup, at most a day old.
- **`raw_events` is no longer strictly append-only.** A deletion is the only path, and it empties the rollups in the same transaction, so a rebuild still makes what is stored.
- **A large dashboard makes the request slow,** since the deletion runs inside it. The first thing to change is to have the worker run it, with Settings saying it is under way.
- **GitHub refuses the ownership read for this token.** The docs name no scope for it; `/user/orgs` needs `read:org`, which the flow already asks for. Owners would then see no Settings on an organization's dashboard, and nothing else changes. Check it on production by opening Settings on an organization you own.
- **Rollback** is reverting the app and the API. The two columns and the trigger can stay.

## Dependencies

- No owner-only step.
- lunamill-ai/lunamill's pull request merges after lunamill-ai/lunamill.ai's, as the Repositories section records.
- No open issue has to be built before this one, and none waits on it.

## Proposed docs

The new section of `docs/usage/dashboard.md`:

```markdown
## Delete what was sent

Open **Settings** on the dashboard and choose **Delete usage**. It asks once, then deletes everything that dashboard holds. It can't be undone.

- **Your own dashboard** is yours to delete. Your account and your machines stay, and what they send from then on shows as before.
- **An organization's shared dashboard** can be deleted only by an owner of the organization on GitHub. Only an owner sees Settings while its dashboard is open.
- **Each dashboard is deleted on its own.** Deleting yours leaves what you shared on an organization's, and deleting an organization's leaves each member's own.
- **What was deleted isn't taken again.** Anything dated before the deletion is dropped when it arrives, so neither the Report job nor `lunamill telemetry report --days 180` brings it back.
- **Backups keep a copy for 7 more days.**
- **Your account, and the names of your machines and keys, can't be deleted yet.**
```

The sentences that replace "there is no way to have it deleted yet":

- `docs/usage/README.md`: "**What you already sent stays** until you [delete it](dashboard.md#delete-what-was-sent)."
- `docs/usage/dashboard.md`, Keys: "What it already sent stays until you [delete it](#delete-what-was-sent)."
- `docs/usage/what-is-sent.md`: "**It is kept until it is deleted,** which [you do on the dashboard](dashboard.md#delete-what-was-sent)."
- `docs/usage/cloud-builds.md`, after the `--days 180` transcript: "What is dated before the dashboard's usage was last [deleted](dashboard.md#delete-what-was-sent) isn't taken again."
