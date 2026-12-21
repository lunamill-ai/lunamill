// The guard on the tool that starts an agent: which agents it ties to a
// ticket, and which it refuses.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkAgent, type Deps } from "../src/guard-agent.mts";
import type { Clock } from "../src/lib/clock.mts";
import { newAgent, type WorkAgents } from "../src/lib/work-agents.mts";

const READER = "lunamill-ticket-reader";
const READINESS = "lunamill-ticket-readiness";
const NOW = "2026-12-20T12:00:00.000Z";
const unnamed = (type: string) =>
  `Blocked by lunamill guard agent: a ${type}'s prompt starts with the line "lunamill-ticket: KEY", for a ticket this session is refining with others.`;
const BATCH: Clock = { issue: null, batch: ["51", "52"], start: NOW };

/** The guard's answer to a session starting an agent, and what it recorded. */
async function start(
  subagent_type: string,
  prompt: string,
  clock: Clock | null = BATCH,
  over: Partial<Deps> = {},
  kept: WorkAgents = {},
) {
  const refusal = await checkAgent(
    {
      session_id: "s1",
      tool_use_id: "toolu_1",
      tool_input: { subagent_type, prompt },
    },
    {
      clock: () => clock,
      agents: { read: () => kept, write: (_, all) => void (kept = all) },
      locked: async (_, fn) => (fn(), true),
      read: async (typed) => {
        const key = typed.replace("acme/shop#", "");
        return { key, ref: `#${key}` };
      },
      now: () => new Date(NOW),
      ...over,
    },
  );
  return { refusal, kept };
}

describe("lunamill guard agent", () => {
  it.each([
    [READER, "lunamill-ticket: 52\n\nRefine it.", "52"],
    [READINESS, "lunamill-ticket: 51", "51"],
    ["general-purpose", "lunamill-ticket: 51\r\nLook.", "51"],
    [READER, "lunamill-ticket: acme/shop#52\nRefine it.", "52"],
  ])(
    "records that a %s starting %j works for %s",
    async (type, prompt, key) => {
      expect(await start(type, prompt)).toEqual({
        refusal: null,
        kept: { toolu_1: newAgent(key, type, NOW) },
      });
    },
  );

  it.each([
    ["with no line", READER, "Refine #51.", BATCH],
    ["with words after the key", READER, "lunamill-ticket: 51 please", BATCH],
    ["with the line further down", READER, "Hi\nlunamill-ticket: 51", BATCH],
    ["with a key outside the batch", READER, "lunamill-ticket: 99", BATCH],
    [
      "with the clock on one ticket",
      READER,
      "lunamill-ticket: 51",
      { issue: "51", start: NOW },
    ],
    ["with no clock", READER, "lunamill-ticket: 51", null],
    ["with no line in a batch", READINESS, "Read #51.", BATCH],
  ] as const)("refuses an agent %s: %s", async (_, type, prompt, clock) => {
    expect(await start(type, prompt, clock)).toEqual({
      refusal: unnamed(type),
      kept: {},
    });
  });

  it("refuses any other agent whose line names a ticket outside the batch, naming it", async () => {
    expect(await start("Explore", "lunamill-ticket: 99\nLook.")).toEqual({
      refusal:
        "Blocked by lunamill guard agent: #99 is not a ticket this session is refining with others.",
      kept: {},
    });
  });

  it.each([
    ["Explore", "Find the cart.", BATCH],
    [READINESS, "Read #51.", { issue: "51", start: NOW }],
    ["Explore", "lunamill-ticket: 99", null],
  ] as const)(
    "lets a %s starting %j through, recording nothing",
    async (type, prompt, clock) => {
      expect(await start(type, prompt, clock)).toEqual({
        refusal: null,
        kept: {},
      });
    },
  );

  it("keeps the agents recorded before", async () => {
    const earlier = { toolu_0: newAgent("52", READER, NOW) };
    const { kept } = await start(
      READER,
      "lunamill-ticket: 51",
      BATCH,
      {},
      earlier,
    );
    expect(kept).toEqual({
      ...earlier,
      toolu_1: newAgent("51", READER, NOW),
    });
  });

  it("refuses an agent whose ticket it could not record", async () => {
    const { refusal } = await start(READER, "lunamill-ticket: 51", BATCH, {
      locked: async () => false,
    });
    expect(refusal).toContain("couldn't record which ticket");
  });
});

describe("lunamill guard agent, run as the hook runs it", () => {
  it("records a reader beside the session's clock, and exits 2 with the reason for one it refuses", () => {
    const dir = mkdtempSync(join(tmpdir(), "guard-agent-"));
    try {
      execFileSync("git", ["init", "-q", dir]);
      writeFileSync(join(dir, ".git", "work-clock-s1"), JSON.stringify(BATCH));
      const run = (prompt: string) =>
        spawnSync(
          process.execPath,
          [
            join(import.meta.dirname, "..", "bin", "lunamill.js"),
            "guard",
            "agent",
          ],
          {
            cwd: dir,
            encoding: "utf8",
            env: { ...process.env, LUNAMILL_TELEMETRY_SPOOL: join(dir, "q") },
            input: JSON.stringify({
              session_id: "s1",
              tool_name: "Agent",
              tool_use_id: "toolu_9",
              tool_input: { subagent_type: READER, prompt },
            }),
          },
        );

      expect(run("lunamill-ticket: 51\nRefine it.").status).toBe(0);
      expect(
        JSON.parse(readFileSync(join(dir, ".git", "work-agents-s1"), "utf8")),
      ).toEqual({
        toolu_9: expect.objectContaining({ ticket: "51", type: READER }),
      });
      const refused = run("Refine it.");
      expect([refused.status, refused.stderr.trim()]).toEqual([
        2,
        unnamed(READER),
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
