import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseClock,
  readClock,
  SESSION_FILE,
  writeClock,
} from "../src/lib/clock.mts";
import { newAgent, readAgents, writeAgents } from "../src/lib/work-agents.mts";

const START = "2026-11-22T12:00:00Z";

describe("the cost clock's file", () => {
  it("reads the ticket's key", () => {
    expect(
      parseClock(JSON.stringify({ issue: "PROJ-12", start: START })),
    ).toEqual({ issue: "PROJ-12", start: START });
  });

  it("reads a clock written before tickets had keys, its number as the key", () => {
    expect(parseClock(JSON.stringify({ issue: 12, start: START }))).toEqual({
      issue: "12",
      start: START,
    });
  });

  it("reads a clock on no ticket", () => {
    expect(parseClock(JSON.stringify({ issue: null, start: START }))).toEqual({
      issue: null,
      start: START,
    });
  });

  it("reads the pull request and the stage it holds, and neither from a clock written before it held them", () => {
    expect(
      parseClock(
        JSON.stringify({ issue: "12", pr: 34, stage: "answer", start: START }),
      ),
    ).toEqual({ issue: "12", pr: 34, stage: "answer", start: START });
    expect(parseClock(JSON.stringify({ issue: "12", start: START }))).toEqual({
      issue: "12",
      start: START,
    });
  });

  it("reads where the next cost note measures from, and none when it is no time", () => {
    expect(
      parseClock(
        JSON.stringify({ issue: "12", start: START, costFrom: START }),
      ),
    ).toEqual({ issue: "12", start: START, costFrom: START });
    expect(
      parseClock(
        JSON.stringify({ issue: "12", start: START, costFrom: "soon" }),
      ),
    ).toEqual({ issue: "12", start: START });
  });

  it("reads the tickets of a batch, and none when they are not keys", () => {
    const clock = { issue: null, start: START };
    expect(
      parseClock(JSON.stringify({ ...clock, batch: ["51", "52"] })),
    ).toEqual({ ...clock, batch: ["51", "52"] });
    expect(parseClock(JSON.stringify({ ...clock, batch: [51] }))).toEqual(
      clock,
    );
    expect(parseClock(JSON.stringify({ ...clock, batch: [] }))).toEqual(clock);
  });

  it.each([
    ["a start that is no time", JSON.stringify({ issue: "12", start: "soon" })],
    ["a ticket that is neither", JSON.stringify({ issue: [12], start: START })],
    ["text that is not JSON", "{"],
  ])("is null for %s", (_what, text) => {
    expect(parseClock(text)).toBeNull();
  });
});

describe("a batch in a clone lunamill workspace made", () => {
  it("is kept in the session's first checkout, by the keys typed there", () => {
    const dir = mkdtempSync(join(tmpdir(), "clock-"));
    const here = process.cwd();
    const first = join(dir, "first");
    try {
      mkdirSync(first);
      execFileSync("git", ["init", "-q", join(dir, "clone")]);
      writeFileSync(
        join(dir, "clone", ".git", SESSION_FILE),
        JSON.stringify({ dir: first, there: "51", here: "acme/api#51" }),
      );
      process.chdir(join(dir, "clone"));
      const clock = {
        issue: null,
        start: START,
        batch: ["acme/api#51", "acme/shop#52"],
      };
      const agents = { toolu_1: newAgent("acme/api#51", "a-reader", START) };
      writeClock("s1", clock);
      writeAgents("s1", agents);

      const kept = (name: string) =>
        JSON.parse(readFileSync(join(first, name), "utf8"));
      expect(kept("work-clock-s1").batch).toEqual(["51", "acme/shop#52"]);
      expect(kept("work-agents-s1").toolu_1.ticket).toBe("51");
      expect(readClock("s1")).toEqual(clock);
      expect(readAgents("s1")).toEqual(agents);
    } finally {
      process.chdir(here);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
