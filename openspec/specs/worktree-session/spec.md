# worktree-session Specification

## Purpose

What `lunamill session-start` does for a session Claude Code's desktop app starts in a worktree, whose skills, agents, and hooks come from the repository's main checkout: the worktree's state, and bringing the main checkout up to the default branch when that loses nothing.

## Requirements

### Requirement: A worktree session

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A worktree session

- **WHEN** `lunamill session-start` runs in a repository's main checkout with hook input whose `cwd` is in another working tree of the same repository
- **THEN** the session is a worktree session. Input with no `cwd`, a `cwd` in the same working tree or in no working tree of this repository, or a hook that runs in a folder that is not the repository's main checkout, is not one, and the hook prints what it prints today.

### Requirement: The worktree's state block

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The worktree's state block

- **WHEN** the session is a worktree session
- **THEN** the `## Repository state at session start` block holds `git status -sb` of the worktree, not of the main checkout. The list of local branches under it is unchanged.

### Requirement: Fast-forward the main checkout

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: Fast-forward the main checkout

- **WHEN** in a worktree session, after the hook's fetch, the main checkout's `HEAD` lacks a commit of `REMOTE/BRANCH`, the main checkout is on `BRANCH`, has no uncommitted changes to tracked files, and has no commit `REMOTE/BRANCH` lacks
- **THEN** the hook runs `git merge --ff-only REMOTE/BRANCH` in the main checkout and prints, after the state block, `✓ Brought the main checkout at PATH up to REMOTE/BRANCH, so this session's skills are the newest.` PATH is the main checkout's absolute path.

### Requirement: A main checkout on another branch

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A main checkout on another branch

- **WHEN** the main checkout is behind and on another branch
- **THEN** the hook changes nothing and prints `? This session's skills come from the main checkout at PATH, which is behind REMOTE/BRANCH and was left as it is: it is on OTHER.`, then `  To use the newest: git -C PATH switch BRANCH && git -C PATH pull --ff-only`. OTHER is the branch's name, or `a detached HEAD`. In the commands of 4 to 7, a word that PATH, REMOTE, or BRANCH gives a character other than a letter, a digit, or one of `/ . _ - + : @ % ,` is written in single quotes, with a single quote in it as `'\''`, and any other word as it is. The sentence before a command names PATH as it is.

### Requirement: A main checkout with uncommitted changes

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A main checkout with uncommitted changes

- **WHEN** it is behind, on `BRANCH`, and has uncommitted changes to tracked files
- **THEN** the hook changes nothing and prints the line of 4 ending `: it has uncommitted changes.`, then `  To use the newest, commit or stash them, then: git -C PATH pull --ff-only`.

### Requirement: A main checkout with commits the remote lacks

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A main checkout with commits the remote lacks

- **WHEN** it is behind, on `BRANCH`, clean, and has commits `REMOTE/BRANCH` lacks
- **THEN** the hook changes nothing and prints the line of 4 ending `: its BRANCH has N commits REMOTE/BRANCH lacks.`, with `1 commit` for one, then `  To see them: git -C PATH log REMOTE/BRANCH..BRANCH`.

### Requirement: A refused fast-forward

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A refused fast-forward

- **WHEN** the fast-forward of 3 fails
- **THEN** the hook prints the line of 4 ending `: git refused the fast-forward: REASON.`, where REASON is the first line of git's error, then `  To see why: git -C PATH merge --ff-only REMOTE/BRANCH`.

### Requirement: One line, in order

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: One line, in order

- **WHEN** the main checkout is behind
- **THEN** Exactly one of the lines of 3 to 7 prints, checked in that order: another branch, uncommitted changes, commits the remote lacks, then the fast-forward. It prints after the state block and before the line that says to run `npm ci`, if any, and that line is worked out after the fast-forward, so it prints when the fast-forward brought a newer `package-lock.json`. After a fast-forward the hook prints no line about the config (settings-lock).

### Requirement: A main checkout not behind

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A main checkout not behind

- **WHEN** the main checkout is not behind, or the default branch cannot be told
- **THEN** the hook prints nothing new and changes nothing.

### Requirement: A check that fails

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: A check that fails

- **WHEN** a git command that decides between the lines of 3 to 6 fails
- **THEN** the hook prints none of the lines of 3 to 7 and runs no fast-forward. Neither that nor the refused fast-forward of 7 changes the hook's exit code or stops any of its other output.

### Requirement: The docs of a worktree session

Lunamill SHALL behave as the scenario below says, in the Spec line's own words.

#### Scenario: The docs of a worktree session

- **WHEN** a reader opens `docs/integrations/claude-code.md` or `docs/reference/cli-internal.md`
- **THEN** `docs/integrations/claude-code.md` has the session-start bullet and the "A session in a worktree" section ticket 187's `## Proposed docs` shows, and the `lunamill session-start` row in `docs/reference/cli-internal.md` reads `A hook that shows unfinished branches and each ticket's state, and brings a worktree session's main checkout up to date`.
