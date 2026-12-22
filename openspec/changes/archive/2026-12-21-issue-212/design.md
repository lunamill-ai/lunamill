# Design

## Where it goes

- **`src/poller.mts`.** `main` reads `LUNAMILL_SERVES` and picks one of two loops. `serve` and `hosted` stay the loop for one repository. A second pass function for an organization follows `onceEach`, which already reads the board once, calls `triggerInEffect` for each repository, and runs `tick` with a fresh `State` and a `REPO: ` prefix. Differences from `onceEach`: the preset's text comes from `file("ORG/lunamill-config", "lunamill-preset.yaml")` at every pass, not from disk; a repository is served only with `own-server`, and only when it follows its organization's preset and its owner is ORG; a left repository's line is logged once, from a map of repository to last line kept in the loop's state; no `::warning::` mark, since it is not a workflow's run. Read the preset through a function like `used`, so only the keys it uses are checked, then `presetSettings`' parse with `preset: true`.
- **The repository's lock is read once for both answers.** `triggerInEffect` already reads the config and the lock. Return the pins with the trigger, or add a sibling that does, and tell a lock that is missing from one that threw or did not parse (line 19). Add one function beside `pollerOf` for "follows its organization's preset": `pollerOf(pins)` against the repository's own owner and `lunamill-config`, in lowercase. The poller, `hostedSettings` (before the trigger), and `withPoller` all call it.
- **Sign-in.** A small module beside the poller, such as `src/poller-sign-in.mts`, gives each pass a token: from `LUNAMILL_BOARD_TOKEN`, or from the App. For the App use `appJwt` in `src/code-host/github-app.mts`, find the installation with `GET /orgs/ORG/installation` (and `GET /repos/OWNER/NAME/installation`, as `installationOf` does, when it serves one repository), and `POST /app/installations/ID/access_tokens` with `permissions` of `organization_projects: read`, `contents: read`, `pull_requests: read`, `issues: write`, `actions: write`, and no `repositories`. Export the permissions as one constant there. Keep the token and its `expires_at` in the loop's state. `hosted`, `tick`, and the organization's pass take the token from `d.env.LUNAMILL_BOARD_TOKEN` today, so set that key in the `env` each pass is given, and leave `readConfig` alone.
- **`src/config.mts`, `withPoller`.** Set `pollerIn` for `own-server` too, only where that function holds for `s.repository`. Leave `github-action` as it is. Then every reader of `pollerIn` is checked: `watchOf` in `src/lib/work-status.mts` (line 28), `neverRead` in `src/preset.mts` (lines 26 and 27), the poller's check in `src/doctor.mts` (line 29, only with `github-action`), `leftovers` in `src/runner/setup.mts` (line 29), the `cron` line in `src/workflow-files.mts` and `src/sync.mts` (unchanged: no `cron` with `own-server`), and `src/explain.mts`.
- **`src/preset-commands.mts`, `scheduleFault`.** Return null when the preset's `builds.trigger` is set and is not `github-action` (line 25).
- **`src/init-org.mts` and `src/workflow-files.mts`.** The question goes where `pollMinutes` is asked, inside `needsPreset`. `presetText` and `pollerWorkflow` take the trigger, or a null interval, and leave out `poll-minutes` and the poller's `cron` line. The App's slug comes from the installation's `app_slug`, which `installation()` in `src/code-host/github.mts` reads and drops: add it to `Installation`, and a method on the organization's host for the App's settings page beside `appsPage()`. The step prints through `say.action` and `say.step`, as `init`'s "Left to do" does.
- **`src/init.mts`, `pollerStep`.** `LUNAMILL_SERVES` in place of `LUNAMILL_REPOSITORY`, and the App's two variables when `organization.setUp` (line 11). `organizationVariableNames` drops the values GitHub's answer holds: keep the client ID's. The page is `appsPage()`'s address. For line 30, find whether `init` already skips the question and the step under such a preset, and change only what does not hold.
- **Docs.** Load the `docs-writing` skill first. `docs/cloud/hosting-the-poller.md` is "7." above with its headings two levels up. The section in "8." goes under "Tokens and secrets" in `docs/integrations/github-organizations.md`. "5." lists the rest. `docs/reference/cli.md`, `docs/reference/glossary.md`, `docs/security/risks.md`, and `README.md` are searched for the old variable, the old `sync` ending, and "serves one repository", and changed where they show them. `docs-reader` reads the changed pages before the pull request opens.
- **Specs.** `lunamill specs new 212`, then `lunamill specs finish 212` in the same pull request. Read each spec named above before changing it.

## Contracts

- **Environment of the hosted poller:** `LUNAMILL_SERVES` (`ORG` or `OWNER/NAME`), `LUNAMILL_APP_CLIENT_ID`, `LUNAMILL_APP_PRIVATE_KEY` (a PEM, with real line ends or the two characters `\n` for each, as some hosts store it), and `LUNAMILL_BOARD_TOKEN`. The five retired variables are still named as today. `LUNAMILL_REPOSITORY` is read only for line 3.
- **Whether a name is an organization:** one with no `/` is asked as `GET users/NAME`, whose `type` says which, and whose 404 is line 4's unknown name. One with a `/` is not asked.
- **The preset's repository:** `CONFIG` in `src/init-org.mts`, `lunamill-config`, under the owner `LUNAMILL_SERVES` names.
- **The lock** is unchanged: `poller: true` on a pin, and `poller-reads` under a folder's pin, already say what both sides need.

## States

- **The loop for an organization:** not signed in, signed in with a token and its end time, preset read or a reason not to poll, and for each repository the last "left" line logged. A reason is logged at the first pass it holds and when it changes, as `hosted` does with `state.reason`.
- **`failuresInARow`** counts a failed sign-in, a failed read of the preset, and a failed read of the board. A repository's own failed read counts in that repository's fresh `State` only, so its line always says `1 in a row`.

## Edge cases

- **A repository that writes `own-server` itself over a preset with `github-action` and `poll-minutes`.** Since #209, sync drops the preset's `poll-minutes`, so it is accepted. `triggerInEffect` reads the repository's own line first, so the hosted poller serves it and the schedule leaves it. `neverRead` skips `builds.poll-minutes` there because no layer sets it any longer: keep a test on that.
- **An organization's repository with a poller of its own and no preset** is polled from its lock as today, and the organization's poller leaves it with line 15's line.
- **A token that ends in the middle of a pass.** A pass over many repositories is far shorter than 10 minutes. If the code host still answers 401 with a token, the pass's read fails and the next pass makes a new one: drop the kept token on a 401.
- **The App is not installed on the owner,** or lacks a permission asked for: the code host refuses the token, which is line 8's `read failed`, with its reason.
- **Two preset pins that each hold a poller:** `pollerOf` takes the first, on both sides.
- **A repository of another owner on the board,** or a personal one that follows acme's preset: never the organization's poller's, and its own poller serves it.

## Risks and rollback

- **A repository's own poller that is not updated keeps starting its tickets after the organization's starts them too.** Both would post a start for the same ticket in the same minute. The docs say to stop a repository's own poller: do that first if it happens.
- **A repository that hosts its own poller and follows the preset stops being served when its poller is updated,** before the organization hosts one. The release notes say to rename the variable and, in an organization, to host the organization's poller first.
- **An organization that deletes `lunamill-poller.yml`** makes every later pin `poller: false`, so its repositories are on their own again. The docs page says to keep the file.
- **Rollback:** set `builds.trigger: github-action` in the preset and put the `cron` line back. The schedule serves each repository again as its update merges.

## Dependencies

- Nothing from the owner is needed to build. The sign-in is the one the scheduled poller and `lunamill init --org` already use.
- No file under `.github/workflows/` changes, so it builds in the cloud.
- It waits on no open ticket, and none waits on it.
