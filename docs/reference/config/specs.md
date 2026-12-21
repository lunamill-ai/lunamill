# `specs`

Which spec tool your project uses, if any. Either way, refinement writes
a [Spec, a design, and a list of tasks](../../concepts/specs.md#a-change-your-users-will-see)
into the ticket of each change your users will see.

```yaml
specs: none # the default: the Spec is kept only in the ticket
```

```yaml
specs: openspec # each build also writes the Spec into openspec/specs/
```

With `openspec`, the [spec tool](../../integrations/openspec.md) keeps
`openspec/specs/` describing what your project does, readable without
opening a ticket.

**`lunamill init` asks "Which spec tool do you use?"** when no `specs`
line or [preset](../../concepts/presets.md) answers it. For `openspec`, it
runs `npm install --save-dev @fission-ai/openspec` when `package.json`
doesn't list it, writing a small private `package.json` first if there is
none.

To turn it on later, write `specs: openspec` and run `lunamill init`
again, which keeps your config. Without the spec tool installed, a
build stops at its first spec step and says to run `lunamill init`.

`lunamill specs list` prints the specs your repository keeps. A build
runs `lunamill specs new`, `check`, and `finish` itself
([Your repository's commands](../cli.md#your-repositorys-commands)).

## `specs.check`

The command that checks your specs are well formed. `lunamill specs check`
runs it, and so does a build after writing a spec. It takes the block
form, whose `type` is what the one-line form names:

```yaml
specs:
  type: openspec
  check: npx --no-install openspec validate --all --strict --no-interactive
```

- **Default:** the command above, so most repositories leave `check` out.
- **`check: none`** goes back to the spec tool's own check.
- **It runs with `DO_NOT_TRACK=1`,** so the spec tool collects no usage
  statistics.
- **With `specs: none`,** a `check` line fails `lunamill config check`.
