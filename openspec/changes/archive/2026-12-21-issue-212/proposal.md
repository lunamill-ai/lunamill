# Proposal

From [lunamill-ai/lunamill#212](https://github.com/lunamill-ai/lunamill/issues/212), whose "Proposed docs" holds the approved transcripts and docs.

## Why

An organization has two ways to start builds from its board, and neither is both quick and shared:

| Poller                                  | Serves                                         | A build starts                |
| --------------------------------------- | ---------------------------------------------- | ----------------------------- |
| The scheduled one, in `lunamill-config` | Every repository on the board                  | At the next run GitHub starts |
| One you host                            | The one repository `LUNAMILL_REPOSITORY` names | Within about a minute         |

GitHub starts the scheduled one far less often than its `cron` line says. In lunamill-ai it is set to every 10 minutes, and 25 runs in a row, from December 17 to 21, 2026, were mostly 1 to 6 hours apart. A ticket can wait in Ready that long.

Hosting a poller fixes that for one repository. An organization with several needs a worker for each, and each must also set `builds.trigger: own-server`, which a preset with `builds.poll-minutes` refuses today (#209).

The scheduled pass already finds every repository with a Ready ticket: `onceEach` in `src/poller.mts`, which `lunamill poller --once --preset FILE` runs. The hosted loop has no such mode.

### Done when

- One hosted poller, told an organization in place of a repository, starts the builds of every repository on its board within about a minute of a ticket's move to Ready.
- It reads the board, columns, and label from the organization's preset, as the scheduled one does, and a merged change to the preset reaches it without a redeploy.
- A repository can still keep itself out with `builds.trigger: manual`.
- The scheduled poller and the hosted one never both start the same ticket.
- A poller can still serve one repository. `LUNAMILL_SERVES` replaces `LUNAMILL_REPOSITORY`, for either.
- `docs/cloud/hosting-the-poller.md` says how to host one for an organization, and `docs/about/limitations.md` no longer says a hosted one serves one repository.
- A repository whose builds this poller starts is told when it overrides a setting the poller reads only from the preset, as #209 does for the scheduled one.

### Waits on

#209, which settles what a repository's override of its preset does, and when to say it has no effect. It takes `own-server` to mean a poller that reads the repository's own settings, which this ticket changes for a repository that follows its organization's preset.

## What Changes

The Spec lines of the issue, as the requirements under `specs/`.

## Decisions

- **Should `own-server` and a poller for an organization be two settings?** No. `builds.trigger: own-server` covers both, and a repository never says whose poller it uses. A repository that follows the preset in its own owner's `lunamill-config` is served by that organization's poller. A personal account's repository, or another organization's, that follows it keeps its own. The accepted cost: such a repository can't host a poller of its own, with its own board. It stops following the preset to do that.
- **How is a hosted poller told what to serve?** `LUNAMILL_SERVES`, as `acme` or `acme/billing`. It replaces `LUNAMILL_REPOSITORY`, which is no longer read: the poller exits with one line that says to rename it.
- **What does it sign in with?** In an organization, the organization's App, by `LUNAMILL_APP_CLIENT_ID` and `LUNAMILL_APP_PRIVATE_KEY` on the server, making hourly tokens with the five permissions the scheduled poller's token has. A personal account keeps `LUNAMILL_BOARD_TOKEN`. The poller uses the App when both of its variables are set, and the token otherwise.
- **Does `lunamill init --org` ask where the poller runs?** Yes, when it writes a new preset. An organization already set up follows the docs page by hand.
- **Which repository holds the organization's preset?** `OWNER/lunamill-config`, the name `lunamill init --org` gives it. Nothing else can be named.
- **Can the schedule and the hosted poller run side by side?** Yes. Each starts only the repositories with its own trigger in effect, so an organization moves one repository at a time.
- **What does a repository's sync say about a line the hosted poller never reads?** What #209's lines say for the schedule, with `the poller acme hosts`. The way out both name is now `manual` alone, since `own-server` no longer takes a repository out of its organization's poller.
- **What if the hosted poller can't tell a repository's trigger?** It leaves the repository and says so. The schedule starts such a repository, as today, so the two still never start the same ticket.
- **What if the code host can't say at start what the name is?** The poller starts, and says so at the first pass where the code host answers. It exits only at start. A name the code host does not know exits at start with its own line.
- **Where is the App's key kept by the poller?** In its environment only. It writes neither the key nor a token to its log or to a file.
- **Build order:** this waits on nothing. #209, which the owner's text names, is merged. No open ticket waits on this one.

## Threats

| What is held                                                                                                                                                                                                                                                                                                                                | Who can reach it                                                                                                                                                                                                                                                                                                                                                                                                                                           | How established tools handle it                                                                                                                                                                                                                                                                                                                       | What stays exposed                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A private key of the organization's App, in `LUNAMILL_APP_PRIVATE_KEY` on the server that runs the poller. It can make a token with everything the App may do (push code and workflow files, write issues, pull requests, and the board) in every repository the App is installed on. It lasts until an owner deletes it on the App's page. | The poller's own process, which runs no AI, no code from any repository, and nothing but Lunamill's single file. Whoever can read the server's settings or environment: the people with access to the host, the host's provider, and anything else run in that container or with access to its runtime, such as `docker inspect`. The documented command exports the key and names it to `docker run` without its value, so no list of processes shows it. | GitHub's docs on managing an App's private keys: keys don't expire, an App may have several so one can be replaced or deleted without stopping the others, and a key belongs in a secret store, never in code. `actions/create-github-app-token`, which the scheduled poller uses, takes the key as a secret and asks only for the permissions named. | A copy of the key outside the code host. Someone who reads it can act as the App until an owner notices and deletes that key. Deleting it leaves the organization's workflows working, since they use another key. Lunamill can't tell that a key was copied. |
| The token the poller makes from the key, in memory. It reads the board, code, and pull requests, comments on tickets, and starts workflows, in every repository the App is installed on. It can't push. It lasts an hour, and the poller makes the next one before it ends.                                                                 | The poller's own process, and whoever can read that process's memory on the server. It is sent only to the code host's API.                                                                                                                                                                                                                                                                                                                                | GitHub's installation tokens last an hour and can be made with fewer permissions and repositories than the installation has. `actions/create-github-app-token` narrows them the same way, and revokes its token when the job ends.                                                                                                                    | An hour of reading every installed repository's code and starting any workflow there that can be started by hand, for someone who reads it from memory. The poller does not revoke a token before it runs out.                                                |

On a personal account nothing new is held: `LUNAMILL_BOARD_TOKEN` is the classic token a hosted poller holds today.
