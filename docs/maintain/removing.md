# What it changes, and removing it

What Lunamill adds, and how to take it out, all of it or one part. It never
touches your code, your own skills, agents, or workflows, or your tickets
and pull requests beyond its comments and labels.

## What it adds

- **In your repository:** its config, its skills, agents, and rules,
  two workflow files, a line in your agent's instructions, and a few hooks
  ([Claude Code](../integrations/claude-code.md#what-setup-adds) lists
  each file). Nothing is installed there.
- **On your code host:** secrets, labels, statuses, comments, the rule
  that requires the review's verdict, and on a public repository a policy
  ([GitHub](../integrations/github.md#what-setup-adds)).
- **On your board:** its columns and three fields
  ([GitHub Projects](../integrations/github-projects.md#what-setup-adds)).
- **For an organization,** once:
  [GitHub organizations](../integrations/github-organizations.md#what-setup-adds).
- **On your machine:** the `lunamill` command, the versions it downloads
  in `~/.cache/lunamill/`, the clones of a ticket's other repositories in
  `~/.local/share/lunamill/work/`, a small record of each session in
  `~/.local/state/lunamill/`
  ([Usage reporting](../usage/README.md#turn-it-off)), and your tokens and
  presets in `~/.config/lunamill/`
  ([The file on your machine](../security/credentials.md#the-file-on-your-machine)).

## Before you remove it

- **Let running builds finish,** or stop them.
- **Stop requiring the review's verdict** on your default branch, or every
  pull request waits on it forever. On your personal account, delete the
  ruleset "Lunamill" ([GitHub](../integrations/github.md#what-setup-adds)).
  In an organization, ask an owner to set your repository's `lunamill`
  property to "off", under Custom properties.

## Removing it

```bash
lunamill remove
```

It shows what it will delete or change and asks first. Then it deletes
Lunamill's files, takes its lines out of the files it shares with your
coding agent, and prints what is left for you to remove by hand, such as
secrets, labels, the board's fields, and the tokens on your machine.

It commits nothing: commit the changes on a branch and merge them. Then delete the public repository's
policy by hand
([A public repository](../integrations/github.md#a-public-repository-1)).

If builds in the cloud sent their
[usage](../usage/cloud-builds.md#turn-it-off), in early access, delete the
secret `LUNAMILL_TELEMETRY_TOKEN` too, which `lunamill remove` doesn't name.

Your review notes, the `attribution` setting, and any `package.json` setup
added for a spec tool stay.

The clones of a ticket's other repositories stay in
`~/.local/share/lunamill/work/` until you run `lunamill workspace 12 --remove`
for each ticket, here 12. It keeps a clone with uncommitted, stashed, or
unpushed work, and names it.

To take Lunamill off your machine, once no repository there uses it:

```bash
lunamill logout
rm ~/.local/bin/lunamill
rm -rf ~/.cache/lunamill ~/.config/lunamill ~/.local/share/lunamill ~/.local/state/lunamill
```

`lunamill logout` revokes the key this machine sends
[usage](../usage/README.md) with, in early access, and changes nothing if
you never signed in.

`~/.config/lunamill/` holds your tokens, which are also stored as your
repositories' secrets
([Removing Lunamill](../security/credentials.md#removing-lunamill)).

## Taking an organization's setup out

An owner does this by hand, on the code host, in this order:

1. **Delete the rule "Lunamill", then the property `lunamill`,** in the
   organization's Settings, under Rules and Custom properties.
2. **Run `lunamill remove` in each repository,** and merge it.
3. **Delete the repository `lunamill-config`,** which stops the
   organization's [poller](../cloud/builds-from-the-board.md#the-poller).
4. **Uninstall the app, then delete it**
   ([Taking the App out](../integrations/github-organizations.md#taking-the-app-out)).
5. **Delete the secrets and the variable** under Secrets and variables,
   Actions, `LUNAMILL_TELEMETRY_TOKEN` among them if builds in the cloud sent
   their usage. Leave the coding agent's if another workflow reads it.
6. **Keep the board, or delete it.**

**It worked when** a pull request in a repository that was set up can
merge with no "Review verdict" required.

## Undoing one part

Remove the part's key from `.lunamill/config.yaml`, run `lunamill sync`,
and merge. Then delete its secret. To turn off the automated review, for
example, delete the
[`pr-review`](../reference/config/pr-review.md#pr-review) line, sync and
merge, then delete
`CLAUDE_CODE_OAUTH_TOKEN` if builds in the cloud don't use it:

```bash
gh secret delete CLAUDE_CODE_OAUTH_TOKEN
```
