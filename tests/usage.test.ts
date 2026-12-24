import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PRICES as SERVER_PRICES } from "../packages/telemetry/src/prices.mts";
import { PRICES, requestPrice } from "../src/lib/pricing.mts";
import {
  costNote,
  noteText,
  measureSession,
  readSession,
  requestsOf,
  spendIn,
  unreadable,
  versionIn,
  type Spend,
  type TranscriptFile,
} from "../src/lib/usage.mts";
import { stretchesIn } from "../src/lib/active-time.mts";

const ZERO = {
  input: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  cacheRead: 0,
  output: 0,
};

/** One transcript line: an assistant entry with the request's usage. */
function entry(
  requestId: string,
  model: string,
  usage: Record<string, unknown>,
  timestamp = "2026-11-11T12:00:00Z",
) {
  return JSON.stringify({
    type: "assistant",
    timestamp,
    requestId,
    message: { model, usage },
  });
}

describe("requestPrice", () => {
  it("prices each kind of token at its own rate", () => {
    expect(
      requestPrice("claude-opus-5-5", {
        input: 1_000_000,
        cacheWrite5m: 2_000_000,
        cacheWrite1h: 3_000_000,
        cacheRead: 4_000_000,
        output: 5_000_000,
      }),
    ).toBeCloseTo(4 * 1 + 5 * 2 + 8 * 3 + 0.2 * 4 + 20 * 5);
  });

  it.each([
    ["claude-opus-5-6", 4 * 1 + 5 * 2 + 8 * 3 + 0.2 * 4 + 20 * 5],
    ["claude-sonnet-5-6", 2 * 1 + 2.5 * 2 + 4 * 3 + 0.1 * 4 + 10 * 5],
    ["claude-sonnet-5", 2 * 1 + 2.5 * 2 + 4 * 3 + 0.2 * 4 + 10 * 5],
  ])("prices %s", (model, dollars) => {
    expect(
      requestPrice(model, {
        input: 1_000_000,
        cacheWrite5m: 2_000_000,
        cacheWrite1h: 3_000_000,
        cacheRead: 4_000_000,
        output: 5_000_000,
      }),
    ).toBeCloseTo(dollars);
  });

  it("lists the same prices as the server's table", () => {
    expect(PRICES).toEqual(SERVER_PRICES);
  });

  it("bills a Haiku request over 100,000 prompt tokens at the higher rates", () => {
    const at = (input: number) =>
      requestPrice("claude-haiku-5-5", { ...ZERO, input, output: 1_000_000 });
    expect(at(100_000)).toBeCloseTo(0.01 + 0.5);
    expect(at(100_001)).toBeCloseTo(0.0500005 + 2.5);
  });

  it("counts cached tokens toward Haiku's long-prompt rule", () => {
    expect(
      requestPrice("claude-haiku-5-5", {
        ...ZERO,
        input: 10,
        cacheRead: 100_000,
      }),
    ).toBeCloseTo((10 * 0.5 + 100_000 * 0.05) / 1_000_000, 10);
  });

  it("has no price for a model missing from the list", () => {
    expect(requestPrice("claude-fable-5-1", ZERO)).toBeNull();
  });
});

describe("spendIn", () => {
  it("counts a response its transcript repeats once, by request ID, from its last copy", () => {
    const first = entry("req_1", "claude-sonnet-5-5", { output_tokens: 100 });
    const last = entry("req_1", "claude-sonnet-5-5", { output_tokens: 1000 });
    expect(spendIn([`${first}\n${last}\n`]).dollars).toBeCloseTo(0.01, 6);
  });

  it("splits cache writes into 5-minute and 1-hour ones", () => {
    const spend = spendIn([
      entry("req_1", "claude-opus-5-5", {
        cache_creation_input_tokens: 4_000_000,
        cache_creation: {
          ephemeral_5m_input_tokens: 1_000_000,
          ephemeral_1h_input_tokens: 3_000_000,
        },
      }),
    ]);
    expect(spend.dollars).toBeCloseTo(5 + 24);
  });

  it("skips the zero-usage synthetic entries rather than calling them unpriced", () => {
    const spend = spendIn([
      entry("req_1", "<synthetic>", { input_tokens: 0, output_tokens: 0 }),
    ]);
    expect(spend).toEqual({ dollars: 0, priced: 0, unpriced: new Map() });
  });

  it("names tokens on a model with no price instead of counting them as zero", () => {
    const spend = spendIn([
      entry("req_1", "claude-fable-5-1", {
        input_tokens: 100_000,
        output_tokens: 20_000,
      }),
      entry("req_2", "claude-sonnet-5-5", { output_tokens: 1000 }),
    ]);
    expect(spend.unpriced).toEqual(new Map([["claude-fable-5-1", 120_000]]));
    expect(spend.dollars).toBeCloseTo(0.01);
  });

  it("counts only entries from the clock's start on", () => {
    const spend = spendIn(
      [
        [
          entry(
            "req_1",
            "claude-sonnet-5-5",
            { output_tokens: 1000 },
            "2026-11-11T11:59:59Z",
          ),
          entry(
            "req_2",
            "claude-sonnet-5-5",
            { output_tokens: 2000 },
            "2026-11-11T12:00:00Z",
          ),
        ].join("\n"),
      ],
      "2026-11-11T12:00:00Z",
    );
    expect(spend.dollars).toBeCloseTo(0.02);
  });

  it("counts up to its end time, not including it, where the next window starts", () => {
    const texts = [
      [
        entry(
          "req_1",
          "claude-sonnet-5-5",
          { output_tokens: 1000 },
          "2026-11-11T11:59:59Z",
        ),
        entry(
          "req_2",
          "claude-sonnet-5-5",
          { output_tokens: 2000 },
          "2026-11-11T12:00:00Z",
        ),
      ].join("\n"),
    ];
    const end = "2026-11-11T12:00:00Z";
    expect(spendIn(texts, null, end).dollars).toBeCloseTo(0.01);
    expect(spendIn(texts, end, null).dollars).toBeCloseTo(0.02);
  });

  it("counts a request whose entries straddle the end time in the window of its last entry", () => {
    const texts = [
      [
        entry(
          "req_1",
          "claude-sonnet-5-5",
          { output_tokens: 1 },
          "2026-11-11T11:59:59Z",
        ),
        entry(
          "req_1",
          "claude-sonnet-5-5",
          { output_tokens: 1000 },
          "2026-11-11T12:00:01Z",
        ),
      ].join("\n"),
    ];
    const end = "2026-11-11T12:00:00Z";
    expect(spendIn(texts, null, end).priced).toBe(0);
    expect(spendIn(texts, end, null).dollars).toBeCloseTo(0.01);
  });

  it("ignores lines that are not usage", () => {
    const spend = spendIn([
      'not json\n{"type":"user","message":{"content":"hi"}}\n',
    ]);
    expect(spend.priced).toBe(0);
  });
});

describe("costNote", () => {
  const spend = (s: Partial<Spend>): Spend => ({
    dollars: 3.414,
    priced: 2,
    unpriced: new Map(),
    ...s,
  });

  it("gives the line and the hidden marker, to the cent", () => {
    expect(
      noteText(costNote({ ok: true, spend: spend({}) }, "#224", "abc")),
    ).toBe(
      "This session used $0.10 of the subscription ($3.41 at API list prices) on #224 since its last note.\n\n<!-- cost: 3.41 session=abc -->",
    );
  });

  it("ends the sentence with the unpriced tokens, and the marker carries the priced sum", () => {
    expect(
      noteText(
        costNote(
          {
            ok: true,
            spend: spend({
              unpriced: new Map([["claude-fable-5-1", 120_000]]),
            }),
          },
          "#224",
          "abc",
        ),
      ),
    ).toBe(
      "This session used $0.10 of the subscription ($3.41 at API list prices) on #224 since its last note, plus 120,000 tokens on claude-fable-5-1 with no price.\n\n<!-- cost: 3.41 session=abc -->",
    );
  });

  it("says the cost could not be measured when no token is priced", () => {
    const note = noteText(
      costNote(
        {
          ok: true,
          spend: spend({
            dollars: 0,
            priced: 0,
            unpriced: new Map([["claude-fable-5-1", 5]]),
          }),
        },
        "#224",
        "abc",
      ),
    );
    expect(note).toMatch(/^This session's cost could not be measured: /);
    expect(note).not.toContain("<!-- cost:");
  });

  it("says the cost could not be measured when the transcript has no usage", () => {
    expect(
      noteText(
        costNote(
          { ok: true, spend: spend({ dollars: 0, priced: 0 }) },
          "#224",
          "abc",
        ),
      ),
    ).toBe(
      "This session's cost could not be measured: its transcript records no usage since its last note.",
    );
  });
});

describe("measureSession", () => {
  const made: string[] = [];
  afterEach(() => {
    for (const dir of made.splice(0)) rmSync(dir, { recursive: true });
  });

  function projects() {
    const root = mkdtempSync(join(tmpdir(), "usage-"));
    made.push(root);
    const dir = join(root, "-home-user-widgets");
    mkdirSync(join(dir, "s1", "subagents"), { recursive: true });
    writeFileSync(
      join(dir, "s1.jsonl"),
      entry("req_1", "claude-sonnet-5-5", { output_tokens: 1000 }),
    );
    writeFileSync(
      join(dir, "s1", "subagents", "agent-a.jsonl"),
      entry("req_2", "claude-sonnet-5-5", { output_tokens: 1000 }),
    );
    return root;
  }

  it("reads the session's transcript and its subagents'", () => {
    const measured = measureSession(projects(), "s1", null);
    expect(measured.ok && measured.spend.dollars).toBeCloseTo(0.02);
  });

  it("counts the agents that work for a ticket only where it is asked to, each from its own time", () => {
    const root = projects();
    const subagents = join(root, "-home-user-widgets", "s1", "subagents");
    const at = (hour: number) => `2026-11-09T${hour}:00:00.000Z`;
    const request = (id: string, hour: number, dollars: number) =>
      JSON.stringify({
        ...(JSON.parse(
          entry(id, "claude-sonnet-5-5", { output_tokens: dollars * 100_000 }),
        ) as object),
        timestamp: at(hour),
      });
    writeFileSync(
      join(root, "-home-user-widgets", "s1.jsonl"),
      request("own", 12, 1),
    );
    writeFileSync(
      join(subagents, "agent-a.jsonl"),
      [request("a1", 11, 2), request("a2", 13, 4)].join("\n"),
    );
    writeFileSync(join(subagents, "agent-b.jsonl"), request("b", 12, 8));
    writeFileSync(join(subagents, "agent-c.jsonl"), request("c", 12, 16));
    for (const id of ["a", "b", "c"])
      writeFileSync(
        join(subagents, `agent-${id}.meta.json`),
        JSON.stringify({ toolUseId: `toolu_${id}` }),
      );
    const spent = (timed: boolean, agents: [string, string][]) => {
      const m = measureSession(root, "s1", at(10), at(14), {
        tied: new Set(["toolu_a", "toolu_b"]),
        agents: new Map(agents),
        timed,
      });
      return m.ok && Math.round(m.spend.dollars);
    };

    expect(spent(true, [])).toBe(1 + 16);
    expect(spent(false, [["toolu_a", at(12)]])).toBe(4);
    expect(spent(false, [["toolu_a", at(10)]])).toBe(2 + 4);
    expect(spent(true, [["toolu_b", at(10)]])).toBe(1 + 16 + 8);
  });

  it("says the transcripts are in a form it cannot read, with the version their entries carry", () => {
    const root = projects();
    const odd = JSON.stringify({
      type: "assistant",
      version: "2.2.0",
      message: { content: [] },
    });
    const dir = join(root, "-home-user-widgets");
    writeFileSync(join(dir, "s1.jsonl"), odd);
    writeFileSync(join(dir, "s1", "subagents", "agent-a.jsonl"), odd);

    expect(measureSession(root, "s1", null)).toEqual({
      ok: false,
      reason: "this Lunamill can't read Claude Code 2.2.0's transcript",
      unreadable: { version: "2.2.0" },
    });
  });

  it("says so when the session has no transcript", () => {
    expect(measureSession(projects(), "s2", null)).toEqual({
      ok: false,
      reason: "no transcript for s2",
    });
  });
});

describe("requestsOf", () => {
  const line = (o: Record<string, unknown>) =>
    JSON.stringify({ type: "assistant", ...o });
  const reply = (
    requestId: string | undefined,
    timestamp: string,
    output: number,
    over: Record<string, unknown> = {},
  ) =>
    line({
      ...(requestId ? { requestId } : {}),
      uuid: `u-${timestamp}-${output}`,
      timestamp,
      message: {
        id: `msg-${requestId}`,
        model: "claude-opus-5-5",
        usage: { input_tokens: 2, output_tokens: output },
      },
      ...over,
    });
  const user = (timestamp: string) =>
    JSON.stringify({ type: "user", timestamp, message: { content: "next" } });
  const main = (...lines: string[]): TranscriptFile => ({
    path: "/p/s.jsonl",
    text: lines.join("\n"),
    agent: null,
    meta: null,
  });
  const agent = (id: string, ...lines: string[]): TranscriptFile => ({
    path: `/p/s/subagents/agent-${id}.jsonl`,
    text: lines.join("\n"),
    agent: id,
    meta: { agentType: "Explore", toolUseId: `toolu_${id}` },
  });

  it("gives a request written as several entries once, with its last entry's counts and time", () => {
    const [r] = requestsOf([
      main(
        reply("req_1", "2026-12-02T22:00:01Z", 10),
        reply("req_1", "2026-12-02T22:00:03Z", 484),
        user("2026-12-02T22:00:04Z"),
      ),
    ]);
    expect(r).toMatchObject({
      ids: { requestId: "req_1" },
      at: "2026-12-02T22:00:03.000Z",
      agent: null,
      followed: true,
    });
    expect(r!.tokens.output).toBe(484);
  });

  it("names the agent's call on an agent's request, and null on the session's own", () => {
    const got = requestsOf([
      main(
        reply("req_1", "2026-12-02T22:00:01Z", 1),
        user("2026-12-02T22:00:02Z"),
      ),
      agent("a1", reply("req_2", "2026-12-02T22:00:05Z", 1)),
    ]);
    expect(got.map((r) => [r.ids.requestId, r.agent])).toEqual([
      ["req_1", null],
      ["req_2", "toolu_a1"],
    ]);
  });

  it("names an agent with no .meta.json by its own ID", () => {
    const [r] = requestsOf([
      { ...agent("a1", reply("req_2", "2026-12-02T22:00:05Z", 1)), meta: null },
    ]);
    expect(r!.agent).toBe("agent:a1");
  });

  it("keeps a forked agent's copies of its parent's requests as the parent's, whichever file is read first", () => {
    const parent = main(
      reply("req_1", "2026-12-02T22:00:01Z", 5),
      user("2026-12-02T22:00:02Z"),
    );
    const fork = agent(
      "a1",
      reply("req_1", "2026-12-02T22:00:09Z", 5),
      reply("req_2", "2026-12-02T22:00:10Z", 7),
    );
    for (const files of [
      [parent, fork],
      [fork, parent],
    ]) {
      const got = requestsOf(files);
      expect(got.map((r) => [r.ids.requestId, r.agent])).toEqual([
        ["req_1", null],
        ["req_2", "toolu_a1"],
      ]);
    }
  });

  it("gives a request both transcripts hold to the agent when the agent's entry for it is the earlier", () => {
    const parent = main(
      reply("req_1", "2026-12-02T22:00:09Z", 5),
      user("2026-12-02T22:00:10Z"),
    );
    const child = agent(
      "a1",
      reply("req_1", "2026-12-02T22:00:01Z", 5),
      user("2026-12-02T22:00:02Z"),
    );
    for (const files of [
      [parent, child],
      [child, parent],
    ])
      expect(requestsOf(files).map((r) => [r.ids.requestId, r.agent])).toEqual([
        ["req_1", "toolu_a1"],
      ]);
  });

  it("makes a request's ID from the message's ID, then the entry's, without a request ID", () => {
    const got = requestsOf([
      main(
        reply(undefined, "2026-12-02T22:00:01Z", 1, {
          message: { id: "msg_9", model: "m", usage: {} },
        }),
        reply(undefined, "2026-12-02T22:00:02Z", 1, {
          uuid: "e-7",
          message: { model: "m", usage: {} },
        }),
      ),
    ]);
    expect(got.map((r) => r.ids)).toEqual([
      { message: "msg_9" },
      { entry: "e-7" },
    ]);
  });

  it("says a transcript's newest request is not followed until another entry comes after it", () => {
    const first = reply("req_1", "2026-12-02T22:00:01Z", 1);
    const newest = reply("req_2", "2026-12-02T22:00:03Z", 1);
    const copy = reply("req_2", "2026-12-02T22:00:04Z", 2);
    expect(
      requestsOf([main(first, newest, copy)]).map((r) => r.followed),
    ).toEqual([true, false]);
    expect(
      requestsOf([main(first, newest, copy, user("2026-12-02T22:00:05Z"))]).map(
        (r) => r.followed,
      ),
    ).toEqual([true, true]);
  });
});

describe("a transcript Lunamill cannot read", () => {
  it("is one with assistant entries and no request in a known form", () => {
    const odd = JSON.stringify({
      type: "assistant",
      version: "2.2.0",
      message: { content: [] },
    });
    expect(unreadable([odd])).toBe(true);
    expect(versionIn([odd])).toBe("2.2.0");
    expect(unreadable([entry("req_1", "m", { output_tokens: 1 })])).toBe(false);
    expect(unreadable([JSON.stringify({ type: "user" })])).toBe(false);
  });
});

describe("stretchesIn", () => {
  const at = (s: number) =>
    new Date(Date.UTC(2026, 11, 2, 22, 0, s)).toISOString();
  const e = (type: string, s: number) =>
    JSON.stringify({ type, timestamp: at(s), message: { content: "x" } });

  it("gives working time as stretches with no idle time inside, the subagents' merged in", () => {
    const main = [
      e("user", 0),
      e("assistant", 10),
      e("user", 20),
      e("assistant", 30),
    ].join("\n");
    const sub = [e("user", 5), e("assistant", 15)].join("\n");
    expect(stretchesIn([main, sub])).toEqual([
      [Date.parse(at(0)), Date.parse(at(15))],
      [Date.parse(at(20)), Date.parse(at(30))],
    ]);
  });
});

describe("readSession", () => {
  it("reads the session's transcript, and each agent's with its .meta.json, or none", () => {
    const root = mkdtempSync(join(tmpdir(), "projects-"));
    try {
      const dir = join(root, "p");
      mkdirSync(join(dir, "s1", "subagents"), { recursive: true });
      writeFileSync(join(dir, "s1.jsonl"), "main");
      writeFileSync(join(dir, "s1", "subagents", "agent-a1.jsonl"), "one");
      writeFileSync(
        join(dir, "s1", "subagents", "agent-a1.meta.json"),
        JSON.stringify({ agentType: "Explore", toolUseId: "toolu_1" }),
      );
      writeFileSync(join(dir, "s1", "subagents", "agent-a2.jsonl"), "two");
      const files = readSession(root, "s1")!;
      expect(
        files.map((f) => [f.text, f.agent, f.meta?.toolUseId ?? null]),
      ).toEqual([
        ["main", null, null],
        ["one", "a1", "toolu_1"],
        ["two", "a2", null],
      ]);
      expect(readSession(root, "s2")).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
