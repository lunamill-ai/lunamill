# Host the poller

Run the [poller](../reference/glossary.md#poller) on a server of yours,
and a build starts within about a minute of a ticket's move to Ready.

## What it needs

One always-on container with outbound network access and half a gigabyte
of memory.

How many you host depends on where your repositories are:

| Your repositories                                                            | What to host                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| In an organization, following its [preset](../concepts/presets.md)           | One poller for all of them: [For an organization](#for-an-organization)   |
| On your personal account, or in an organization without following its preset | One poller for each repository: [For one repository](#for-one-repository) |

## Turn it on

### For an organization

An owner of the organization does this, once `lunamill init --org` has
[set it up](../get-started/organization.md#set-an-organization-up-once).
If you chose a server you host there, stop after step 2: the rest is done.
Otherwise a schedule in `acme/lunamill-config`, where `acme` is your
organization, starts your builds until step 4.

1. **Make a key for the server.** The poller signs in as your
   organization's App, with a key of its own:
   [A key for a poller you host](../integrations/github-organizations.md#a-key-for-a-poller-you-host).
2. **Run the image,** with your organization's name in `LUNAMILL_SERVES`.
   First stop any poller that one of its repositories hosts for itself, so
   no ticket is started twice. In place of `0.3.0`, write the version after
   `poller.yml@v` in `.github/workflows/lunamill-poller.yml` of
   `acme/lunamill-config`:

   ```bash
   export LUNAMILL_APP_PRIVATE_KEY="$(cat FILE.pem)"
   docker run -d --restart unless-stopped \
     -e LUNAMILL_SERVES=acme \
     -e LUNAMILL_APP_CLIENT_ID=Iv23liAbCdEfGh \
     -e LUNAMILL_APP_PRIVATE_KEY \
     ghcr.io/lunamill-ai/lunamill-poller:0.3.0
   ```

   **It worked when** its log shows your board's number:

   ```text
   config from lunamill-preset.yaml in acme/lunamill-config on main: board 7, ready column "Ready", label "lunamill", 20 builds an hour in each repository
   ```

3. **Try it on one repository.** Set
   [`builds.trigger`](../reference/config/builds.md#builds) in its
   `.lunamill/config.yaml`, run `lunamill sync`, and merge the config and
   its lock. The poller starts that repository's builds, and the schedule
   leaves it alone:

   ```yaml
   builds:
     trigger: own-server # the poller you host starts the builds
   ```

4. **Turn it on for the rest.** Set the same trigger in
   `lunamill-preset.yaml` of `acme/lunamill-config`, and take out
   `poll-minutes`. Once you merge it, Lunamill's
   [next update run](../maintain/updating.md#what-happens) opens a pull
   request in each repository that follows the preset, and the poller takes
   over each one as you merge its own.

[Turn the organization's schedule off](#turn-the-organizations-schedule-off)
once every repository has moved.

### For one repository

Run `lunamill init` and choose "A server you host" when it asks where the
poller runs. It writes the trigger into `.lunamill/config.yaml`, opens a
pull request, and prints the image and the values to run it with. Or set
[`builds.trigger`](../reference/config/builds.md#builds) yourself, run
`lunamill sync`, and merge the config and its lock:

```yaml
builds:
  trigger: own-server # the poller you host starts the builds
```

Then run the image. In place of `0.3.0`, write the version of Lunamill
`.lunamill/config.lock` names:

```bash
export LUNAMILL_BOARD_TOKEN=YOUR_TOKEN
docker run -d --restart unless-stopped \
  -e LUNAMILL_SERVES=your-name/your-repo \
  -e LUNAMILL_BOARD_TOKEN \
  ghcr.io/lunamill-ai/lunamill-poller:0.3.0
```

`YOUR_TOKEN` is the access token you gave `lunamill init`, which it keeps in
[a file on your machine](../security/credentials.md#the-file-on-your-machine),
or one [you make](../security/credentials.md#secrets).
In an organization `lunamill init --org` set up, there is no such token:
give the poller the App's two variables, with a key an owner makes, as in
steps 1 and 2 above.

**It worked when** its log shows your board's number:

```text
config from .lunamill/config.lock on main: board 1, ready column "Ready", label "lunamill", 20 builds an hour
```

### On a host that builds its own image

Some hosts build an image from a repository in place of running one you
name. Give yours a one-line Dockerfile, such as `poller/Dockerfile`, in
the repository you host the poller for, or in `acme/lunamill-config`:

```dockerfile
FROM ghcr.io/lunamill-ai/lunamill-poller:0.3.0
```

With an entry for your dependency bot
([GitHub](../integrations/github.md#dependabot-and-the-pollers-image)),
each new version of the image comes as a pull request.

### Turn the organization's schedule off

This is optional: a schedule with no repository left to serve starts
nothing, but each run still bills a minute. Once every repository that
follows the preset has merged the change, and none sets `github-action`
itself, take the poller's `cron` line out of
`.github/workflows/lunamill-poller.yml` in `acme/lunamill-config`. Keep the `0 1 * * *` line, which opens the pull
request for each new version of Lunamill:

```yaml
on:
  schedule:
    - cron: "0 1 * * *"
  workflow_dispatch:
```

### Stop hosting it

Set [`builds.trigger`](../reference/config/builds.md#builds) to
`github-action` or `manual` wherever it says `own-server`, in the preset
and in any repository's own config, and merge it. An organization that
turned its schedule off puts back the `cron` line, which
[`lunamill preset check`](../concepts/presets.md#checking-and-releasing)
prints. Then stop the container, and delete
[the server's key](../integrations/github-organizations.md#a-key-for-a-poller-you-host)
if it had one.

## How it works

It reads your board once a minute:
[The poller](builds-from-the-board.md#the-poller) says what it does.

**An organization's poller leaves a repository alone** when it doesn't
follow the organization's preset, or when its trigger is `github-action` or
`manual`. Its log names each one with a ticket in Ready, and why.

## When something goes wrong

### When something fails

| What you see                                                     | What to do                                                                                                   |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `lunamill status` says a Ready ticket is "not started"           | Read the poller's log, where your host shows it                                                              |
| The log says `ready-poller not started:`                         | Set `LUNAMILL_SERVES` as the line says                                                                       |
| The log says `not polling:`                                      | [When its log says `not polling:`](builds-from-the-board.md#when-its-log-says-not-polling) has each line     |
| A comment says a build could not start, on your personal account | Give the token what [Secrets](../security/credentials.md#secrets) names, then move the ticket to Ready again |
| A comment says a build could not start, in an organization       | Install the App on that repository, then move the ticket to Ready again                                      |
| The board stops updating, on your personal account               | Replace the access token, which the board and the poller both use                                            |
| A ticket in Ready is skipped                                     | An open ticket blocks it, and it starts once that one closes                                                 |

## Integrations

- [GitHub Projects](../integrations/github-projects.md)
- [GitHub Actions](../integrations/github-actions.md)
- [GitHub organizations](../integrations/github-organizations.md)
