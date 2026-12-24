# Claude Code

The coding agent: every [session](../reference/glossary.md#session) runs
in it, on your machine and in the cloud.

## What Lunamill uses it for

### Skills in Claude Code

Each [skill](../reference/glossary.md#skill) is a slash command, such as `/lunamill-refine 12`
([Skills and agents](../reference/skills.md#at-a-glance)). `lunamill sync`
writes them to `.claude/skills/lunamill-*/`, and its agents to
`.claude/agents/lunamill-*.md`. Your own go beside them, and a
[plugin](../reference/config/plugins.md#plugins) names one.

The skills read your project's rules from its `CLAUDE.md` files, at the
root and beside the code they govern.

## You need

Claude Code, installed and signed in. `claude --version` prints its
version once it is [installed](https://claude.com/claude-code). Then run
`claude`: if you aren't signed in, it asks you to, and `/login` signs in
again later.

## What setup adds

Every file setup writes in your repository, and what
[`lunamill remove`](../maintain/removing.md) does with it:

| What it writes                                                                                | What `lunamill remove` does               |
| --------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `.lunamill/config.yaml`, `.lunamill/config.lock`, and `.lunamill/rules.md`                    | Deletes them                              |
| `.claude/skills/lunamill-*/` and `.claude/agents/lunamill-*.md`                               | Deletes them                              |
| Six hooks and one folder under `permissions.additionalDirectories` in `.claude/settings.json` | Removes them, and deletes an emptied file |
| `attribution` in `.claude/settings.json`, when it had none                                    | Leaves it                                 |
| One line in `CLAUDE.md`, which loads Lunamill's rules                                         | Removes it, and deletes an emptied file   |
| `.github/workflows/lunamill.yml`, `lunamill-review.yml`, and `.github/lunamill-review.md`     | Deletes them                              |
| A small `package.json`, and `node_modules/` in `.gitignore`, for a spec tool npm installs     | Leaves them                               |

`attribution` leaves out Claude Code's "Co-Authored-By" and "Generated
with" lines, so commits carry only the person's name. Nothing of
Lunamill's own is installed in the repository
([Which version runs](../get-started/install.md#which-version-runs)).

## Tokens and secrets

Sessions on your machine use your own sign-in. Sessions in the cloud read
the secret `CLAUDE_CODE_OAUTH_TOKEN`, which `claude setup-token` prints, or
an API key as `ANTHROPIC_API_KEY`. On your personal account, `lunamill init`
stores it as a secret of the repository; in an organization,
`lunamill init --org` stores it once, as a secret of the organization
([Secrets](../security/credentials.md#secrets)).

### When the Claude token's year is up

A token from `claude setup-token` lasts a year, and then every session in
the cloud fails with an error naming `CLAUDE_CODE_OAUTH_TOKEN`. In its last
30 days, `lunamill doctor` and `lunamill status` warn you, and so does each
session as it starts:

```text
? CLAUDE_CODE_OAUTH_TOKEN stops working by 2026-12-10, in 13 days. Run lunamill init to replace it
```

**On your personal account,** run `lunamill init` there and press Enter at
`Make a new one now?`. It runs `claude setup-token`, which takes any code
your browser gives you and prints a line starting `sk-ant-oat01-`, to
paste at the prompt `lunamill init` is waiting on.

Then run `lunamill init` in each of your other repositories, and press
Enter at `Store the one on this machine, pasted on 2026-11-27, in its place?`.

**In an organization,** an owner runs `lunamill init --org acme` and
presses Enter at `Replace it now?`. The owners are on the organization's
People page.

Re-run a failed run from its page on the Actions tab.

## What Lunamill can and cannot do there

### Hooks

`sync` adds seven [hooks](../reference/glossary.md#hook) to `.claude/settings.json`. They run in a session
you start, never in a [cloud run](../reference/glossary.md#cloud-run):

- **Before a shell command:** blocks a commit on your default branch, a
  push to it, and a force push, and runs
  [`commands.before-commit`](../reference/config/commands.md#commandsbefore-commit)
  before a commit.
- **Before posting ticket text:** refuses a bare `<tag>`, which GitHub
  would drop.
- **When a reviewer starts or stops:** records its cost on the ticket.
- **Before an unattended build writes under `.claude/`:** approves it,
  except for `settings.json` and `settings.local.json`.
- **When a session starts:** shows unfinished branches and where each
  ticket stands, and in a worktree, brings your main checkout's skills,
  agents, and hooks up to date
  ([A session in a worktree](#a-session-in-a-worktree)).
- **Before a file is read, searched, or listed:** refuses Lunamill's
  [credentials file](../security/credentials.md#the-file-on-your-machine).
- **Before an agent starts:** ties each reader to its ticket when a session
  [refines several at once](../workflow/refine.md#several-tickets-at-once),
  so its cost is that ticket's.

Each hook runs the `lunamill` command, so on a machine without it they
block every shell command and agent, and say how to install it. That includes a
session Claude hosts, such as Claude Code on the web. Put this in its
environment's **Setup script**
([Claude's docs](https://code.claude.com/docs/en/cloud-environments)), as
[Install](../get-started/install.md#sessions-in-your-coding-agents-cloud)
explains:

```bash
curl -fsSL https://github.com/lunamill-ai/lunamill/releases/latest/download/install.sh | LUNAMILL_INSTALL_DIR=/usr/local/bin sh
```

### A session in a worktree

A session that Claude Code's desktop app starts in a worktree, a second
folder checked out from the same repository, loads its skills, agents,
and hooks from your main checkout, the folder you cloned, not from the
worktree. So if you haven't pulled your main checkout since Lunamill's
skills last changed, the session follows the old ones.

When a session starts in a worktree, Lunamill fetches your default branch
and checks whether your main checkout is behind it. If it is, the main
checkout is on the default branch, and it has no uncommitted changes,
Lunamill pulls the default branch into it, which loses nothing. The
session follows the new skills from then on, and says:

```text
✓ Brought the main checkout at /home/you/acme up to origin/main, so this session's skills are the newest.
```

Otherwise it leaves the main checkout alone, and the session shows you why
and the command to run, such as:

```text
? This session's skills come from the main checkout at /home/you/acme, which is behind origin/main and was left as it is: it has uncommitted changes.
  To use the newest, commit or stash them, then: git -C /home/you/acme pull --ff-only
```

## Limits that come from Claude Code

- **Its sandbox is not a complete isolation boundary,** in its own
  documentation's words.
- **A session Claude hosts can't reach GitHub's GraphQL API,** so the
  board commands, `lunamill status`, and the ticket commands fail there.
  `lunamill build N` works.
- **`claude setup-token` may end Claude Code's own sign-in.** If a later
  step says the session expired, run `claude` and sign in again.

## When something goes wrong

- **A run in the cloud fails naming `CLAUDE_CODE_OAUTH_TOKEN`:**
  [its year is up](#when-the-claude-tokens-year-is-up).
- **A session blocks every shell command:** the `lunamill` command isn't
  installed on that machine ([Hooks](#hooks)).
