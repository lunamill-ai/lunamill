// The session both repositories test against: a real headless session that
// used a skill and an agent, cut down to what Lunamill reads of it, with
// Claude Code's own totals for it. lunamill.ai adds the same events up.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as ids from "@lunamill-ai/telemetry";
import { readSession } from "../src/lib/usage.mts";
import { sessionEvents } from "../src/telemetry/session-send.mts";

const DIR = fileURLToPath(
  new URL("../packages/telemetry/fixtures/session/", import.meta.url),
);
const json = (name: string) =>
  JSON.parse(readFileSync(`${DIR}${name}`, "utf8")) as unknown;
const claude = json("claude.json") as {
  session_id: string;
  modelUsage: Record<
    string,
    {
      inputTokens: number;
      outputTokens: number;
      cacheReadInputTokens: number;
      cacheCreationInputTokens: number;
    }
  >;
};
type Made = { type: string; data: Record<string, number | string | null> };
const events = (): Made[] =>
  sessionEvents(readSession(DIR, claude.session_id)!, {
    session: claude.session_id,
    repo: "acme/widgets",
    from: "2026-12-02T00:00:00.000Z",
    final: true,
    where: {
      // The folder the session ran in, as its transcripts name it.
      repo: "/work/repo",
      lunamillSkills: new Set(),
      lunamillAgents: new Set(),
      repoAgents: new Set(),
      plugins: [],
    },
    ids,
  }) as Made[];

describe("the recorded session", () => {
  it("gives exactly the fixture's events from its transcripts", () => {
    expect(events()).toEqual(json("events.json"));
  });

  it("holds a skill's run ended by its mark, and an agent's run inside it with a request of its own", () => {
    const made = events();
    const started = made.filter((e) => e.type === "run.started");
    expect(started.map((e) => e.data)).toEqual([
      expect.objectContaining({ kind: "skill", name: "greet", parent: null }),
      expect.objectContaining({
        kind: "agent",
        name: "general-purpose",
        parent: started[0]!.data.run,
      }),
    ]);
    expect(
      made.filter((e) => e.type === "run.ended").map((e) => e.data.ended),
    ).toEqual(["skill-end", "exact"]);
    expect(
      made.filter((e) => e.type === "session.request" && e.data.agent !== null),
    ).toHaveLength(1);
  });

  it("adds up to Claude Code's own totals for it, count for count", () => {
    const sum = { in: 0, out: 0, read: 0, written: 0 };
    for (const e of events())
      if (e.type === "session.request") {
        sum.in += Number(e.data.input);
        sum.out += Number(e.data.output);
        sum.read += Number(e.data.cacheRead);
        sum.written +=
          Number(e.data.cacheWrite5m) + Number(e.data.cacheWrite1h);
      }
    const own = { in: 0, out: 0, read: 0, written: 0 };
    for (const m of Object.values(claude.modelUsage)) {
      own.in += m.inputTokens;
      own.out += m.outputTokens;
      own.read += m.cacheReadInputTokens;
      own.written += m.cacheCreationInputTokens;
    }
    expect(sum).toEqual(own);
    expect(own.in).toBeGreaterThan(0);
  });
});
