# @lunamill-ai/telemetry

What Lunamill sends to lunamill.ai, and nothing else: the event schema, the
field allowlist that drops anything the schema does not list, and the model
price table the server prices tokens with.

The Lunamill CLI builds every event through `validateEvent`, and the
lunamill.ai API checks what it receives with the same function, so the two
cannot disagree about what may be sent. Events hold ids, numbers, model and
stage names, never code, diffs, prompts, transcripts, ticket or pull request
text, file paths, or branch names.
[What is sent](../../docs/usage/what-is-sent.md) lists every field.

The CLI bundles this package, so it is built by `npm install` in the
Lunamill repository (its `prepare` script) and needs no release of its own
to ship inside the CLI.
