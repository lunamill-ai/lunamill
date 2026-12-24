// The guard on what a reader runs: it may read a ticket through Lunamill, and
// write to none.
import { describe, expect, it } from "vitest";
import { COMMANDS } from "../src/commands-list.mts";
import { guard } from "../src/guard.mts";

const READER = "lunamill-ticket-reader";
const REFUSAL =
  "Blocked by lunamill guard reader: a reader writes nothing to a ticket or a pull request. Hand what you found back to the session that started you.";

/** The hook's answer to `agent_type`, or the session itself, running
 * `command`. */
async function run(command: string, agent_type?: string) {
  const err: string[] = [];
  const code = await guard(
    "all",
    { ...(agent_type ? { agent_type } : {}), tool_input: { command } },
    (t) => err.push(t),
  );
  return { code, err };
}

/** What a reader may run, given the arguments that only read. */
const READS = [
  "view",
  "answers",
  "list",
  "blockers",
  "supports",
  "link",
  "branch",
  "next",
  "label",
  "repositories",
];

const WRITES = [
  // Every ticket command but those a reader may run, a new one included.
  ...COMMANDS.filter((c) => c.words[0] === "ticket")
    .map((c) => c.words[1]!)
    .filter((sub) => !READS.includes(sub))
    .map((sub) => `lunamill ticket ${sub} 51`),
  "lunamill ticket edit 51 --body-file b.md",
  "lunamill ticket comment 51 --body-file b.md",
  "lunamill ticket refining 51 52",
  "lunamill ticket label 51 --add spec",
  "lunamill ticket repositories 51 --set acme/shop acme/api",
  "lunamill ticket repositories 51 --add acme/api",
  "lunamill ticket block 51 --by 53",
  "lunamill pr comment 7 --body-file b.md",
  "lunamill pr view 7 --field body",
  'lunamill follow-up "A title" "What is wrong"',
  'lunamill corrections add 51 "I named it after the code."',
  'lunamill corrections add "I named it after the code."',
];

describe("lunamill guard reader", () => {
  it.each([
    ...WRITES,
    "cd ../shop && lunamill ticket edit 51 --body-file b.md",
    "node bin/lunamill.js ticket edit 51 --body-file b.md",
    "FOO=1 /usr/local/bin/lunamill ticket edit 51 --body-file b.md",
    "bash -c 'lunamill ticket edit 51 --body-file b.md'",
    'echo "$(lunamill ticket edit 51 --body-file b.md)"',
    'echo "`lunamill ticket edit 51 --body-file b.md`"',
  ])("refuses a reader's %s", async (command) => {
    expect(await run(command, READER)).toEqual({ code: 2, err: [REFUSAL] });
  });

  it.each([
    "lunamill ticket view 51",
    "lunamill corrections list 51",
    "lunamill ticket answers 51",
    "lunamill ticket list --label spec",
    "lunamill ticket blockers 51",
    "lunamill ticket supports blockers",
    "lunamill ticket link 51",
    "lunamill ticket branch 51",
    "lunamill ticket next 5",
    "lunamill ticket label 51 --was-removed spec",
    "lunamill ticket repositories 51",
    "lunamill config get specs",
    'grep -rn "lunamill ticket edit" docs',
    "grep -rn lunamill pr docs",
    "cat > b.md <<'EOF'\nlunamill ticket edit 51 --body-file b.md\nEOF",
  ])("lets a reader's %s through", async (command) => {
    expect(await run(command, READER)).toEqual({ code: 0, err: [] });
  });

  it.each(WRITES)(
    "lets the session, and any other agent, run %s",
    async (command) => {
      expect(await run(command)).toEqual({ code: 0, err: [] });
      expect(await run(command, "general-purpose")).toEqual({
        code: 0,
        err: [],
      });
    },
  );
});
