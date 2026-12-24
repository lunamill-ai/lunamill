# Builds in the cloud

A build in the cloud takes an approved ticket to a pull request on your
code host's cloud runner, with nobody at the keyboard. Building on your
machine, with `/lunamill-build 12` in a [session](../reference/glossary.md#session),
needs none of this.

```console
$ lunamill build 12
Started a build of ticket 12 in the cloud:
https://your-code-host/your-name/your-repo/runs/123456789
```

## What you get

A pull request marked ready, and a report on the ticket. To start a build
by moving a ticket to Ready, add
[builds that start from the board](builds-from-the-board.md).

## What it needs

Your coding agent's credential, which pays for the session, and an access
token for the code host, which the build acts as. `lunamill init` asks
for both when you check "Builds in the cloud", and stores them as
secrets, so there is nothing to store yourself.

In an organization, an owner's `lunamill init --org` stored them once
([Tokens and secrets](../security/credentials.md#who-handles-a-token)).
[Secrets](../security/credentials.md#secrets) has the steps by hand, for
when `init` can't store them.

## Turn it on

Run `lunamill init` and check "Builds in the cloud".

## How it works

### What a build in the cloud does

Anyone who can write to the repository can start one. The build takes
the ticket with a [claim](../reference/glossary.md#claim), and the
run's log shows what the session says and runs.

The review, and the answers to it, are runs of their own
([What a cloud run is](../security/cloud-runs.md#what-a-cloud-run-is)).

- **It may run for 230 minutes,** which
  [`cloud.max-minutes.build`](../reference/config/cloud.md#cloudmax-minutes)
  changes. A build that ends with no pull request releases its claim.
- **Before the session starts,** `npm ci` runs where your repository's
  root has a `package-lock.json`, then the commands under
  [`commands.before-cloud-session`](../reference/config/commands.md#commandsbefore-cloud-session),
  as your default branch has them.
- **A ticket with nothing to build to** is stopped with the reason:

  ```text
  it has no Spec or Acceptance criteria section, so there is nothing to build yet: refine it first
  ```

- **A ticket that names several repositories** is built one repository
  at a time
  ([Build it in the cloud](../workflow/across-repositories.md#build-it-in-the-cloud)).

**Who it acts as.** On your personal account, the build acts as whoever owns
the access token, and its commits name your coding agent as author. In
an organization, it acts as the organization's app.

- **An agent account,** one a team makes for builds, counts as an
  approver like anyone who can write, but a session never takes a
  comment Lunamill posted as an instruction.
- **Its commits show as verified in an organization,** since the
  organization's app makes them, and your code host signs what an app
  makes. On your personal account they are unsigned.

### What a session can use

- **Hosts.** Its commands reach the npm registry and the hosts under
  [`cloud.allowed-hosts`](../reference/config/cloud.md#cloudallowed-hosts), never your
  code host. Another package manager needs its registry listed:

  ```yaml
  cloud:
    allowed-hosts:
      - pypi.org # pip's registry, and where its files are
      - files.pythonhosted.org
  ```

- **Dependencies.** Your default branch's are installed before it
  starts. A package your code host serves is installed by
  `commands.before-cloud-session`.
- **No Docker, and Git LFS files are only pointers.** A ticket whose gate
  needs either is built on your machine.
- **A browser needs `--no-sandbox`:**

  ```ts
  // playwright.config.ts
  export default defineConfig({
    use: { launchOptions: { args: ["--no-sandbox"] } },
  });
  ```

- **No hook runs,** so neither does
  [`commands.before-commit`](../reference/config/commands.md#commandsbefore-commit).
  Your gate, your CI, and Publish's checks take its place.
- **It can't attach a picture or add a label,** so a ticket whose look
  you pick is better built on your machine.

### What a run costs

- **Your coding agent's use,** which the run's log ends with, and the
  board adds to the ticket's Cost.
- **The cloud runner's minutes,** on a plan that bills them. A run is
  three jobs
  ([GitHub Actions](../integrations/github-actions.md#limits-that-come-from-github)
  says how each is rounded), and the last waits for CI, so CI's minutes
  are paid twice.
- **Several runs for a ticket.** A pull request that uses both rounds of
  review is one build, three reviews, and two answers.
- **A run with nothing to do** is one job of about a minute.

## When something goes wrong

### A change to a workflow file

A session can't change a file under `.github/workflows/`, which runs with
your repository's secrets. Publish then pushes nothing, and comments:

```text
Not pushed: commit 3c9f730 changes .github/workflows/ci.yml, which a build in the cloud can't push.
Build this ticket on your computer: tell a session to work it. The commits are in the run: https://your-code-host/your-name/your-repo/runs/123456789
```

Build it with `/lunamill-build 12` on your machine, which builds the
ticket again and doesn't use the cloud's commits. To look at those, the
run keeps them for seven days, in its artifact `out-build`:

```bash
gh run download 123456789 -n out-build   # the run's number, from its address
git fetch build.bundle HEAD:cloud-12      # its commits, on a branch of their own
```

Publish also refuses commits that add a symbolic link or a submodule,
merge anything but your default branch, are in another person's name,
or close another ticket.

## Integrations

- [GitHub Actions](../integrations/github-actions.md)
- [Claude Code](../integrations/claude-code.md)
- [GitHub](../integrations/github.md)
- [GitHub organizations](../integrations/github-organizations.md)
