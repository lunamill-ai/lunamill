import { describe, expect, it } from "vitest";
import {
  agentSessionId,
  ciRunId,
  homeOf,
  pullStateId,
  readyId,
  requestId,
  runEndedId,
  runStartedId,
  ticketStateId,
  uuidV5,
  workId,
  workingId,
} from "@lunamill-ai/telemetry";
import { stateEvents } from "../src/telemetry/ticket-states.mts";

describe("an ID made from a fact", () => {
  it("is a version 5 UUID, as RFC 9562 makes it", () => {
    expect(
      uuidV5("6ba7b810-9dad-11d1-80b4-00c04fd430c8", "www.example.com"),
    ).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
  });

  it("keeps a ticket state's ID as every stored one has it", () => {
    expect(
      ticketStateId(
        "github",
        "acme/widgets",
        "4",
        "completed",
        "2026-11-02T09:00:00Z",
      ),
    ).toBe("04dbea0c-1a46-58f2-bedb-49f7cfd2e744");
  });

  it("gives a pull request's state one ID for its repository, pull request, state, and time, and another when any differs", () => {
    const id = pullStateId("acme/app", 31, "ready", "2026-11-02T09:00:00Z");
    expect(
      pullStateId("acme/app", 31, "ready", "2026-11-02T09:00:00.000Z"),
    ).toBe(id);
    for (const other of [
      pullStateId("acme/other", 31, "ready", "2026-11-02T09:00:00Z"),
      pullStateId("acme/app", 32, "ready", "2026-11-02T09:00:00Z"),
      pullStateId("acme/app", 31, "draft", "2026-11-02T09:00:00Z"),
      pullStateId("acme/app", 31, "ready", "2026-11-02T09:00:01Z"),
    ])
      expect(other).not.toBe(id);
  });

  it("gives a CI attempt one ID for its repository, run, and attempt, and another when any differs", () => {
    const id = ciRunId("acme/app", 9001, 1);
    expect(ciRunId("acme/app", 9001, 1)).toBe(id);
    for (const other of [
      ciRunId("acme/other", 9001, 1),
      ciRunId("acme/app", 9002, 1),
      ciRunId("acme/app", 9001, 2),
    ])
      expect(other).not.toBe(id);
  });

  it("gives a move to Ready one ID for its ticket's home, key, and time, whichever repository sends it", () => {
    const at = "2026-11-02T09:00:00Z";
    const id = readyId("acme/app", "12", at);
    expect(readyId("acme/api", "acme/app#12", at)).toBe(id);
    expect(readyId("acme/app", "12", "2026-11-02T09:00:00.000Z")).toBe(id);
    for (const other of [
      readyId("acme/api", "12", at),
      readyId("acme/app", "13", at),
      readyId("acme/app", "12", "2026-11-02T09:00:01Z"),
    ])
      expect(other).not.toBe(id);
  });

  it("gives a request one ID for its own ID, and another for another", () => {
    const id = requestId({ requestId: "req_011CXa" });
    expect(requestId({ requestId: "req_011CXa", message: "msg_1" })).toBe(id);
    expect(requestId({ requestId: "req_011CXb" })).not.toBe(id);
  });

  it("makes a request's ID from the message's ID, then the entry's, when it has no request ID", () => {
    const byMessage = requestId({ message: "msg_1", entry: "e1" });
    expect(requestId({ message: "msg_1", entry: "e2" })).toBe(byMessage);
    expect(requestId({ entry: "e1" })).not.toBe(byMessage);
    expect(requestId({ entry: "e1" })).toBe(requestId({ entry: "e1" }));
    // "request:msg_1" and "message:msg_1" are two names.
    expect(requestId({ requestId: "msg_1" })).not.toBe(byMessage);
  });

  it("gives a stretch of working time one ID for its session, start, and end, and another when any differs", () => {
    const [s, a, b] = ["s1", "2026-12-02T22:00:00Z", "2026-12-02T22:10:00Z"];
    const id = workingId(s, a, b);
    expect(workingId(s, "2026-12-02T22:00:00.000Z", b)).toBe(id);
    for (const other of [
      workingId("s2", a, b),
      workingId(s, "2026-12-02T22:00:01Z", b),
      workingId(s, a, "2026-12-02T22:10:01Z"),
    ])
      expect(other).not.toBe(id);
  });

  it("gives a window one ID for its session and start, and another when either differs", () => {
    const id = workId("s1", "2026-12-02T22:00:00Z");
    expect(workId("s1", "2026-12-02T22:00:00.000Z")).toBe(id);
    expect(workId("s2", "2026-12-02T22:00:00Z")).not.toBe(id);
    expect(workId("s1", "2026-12-02T22:00:01Z")).not.toBe(id);
  });

  it("gives a run's start one ID for its run, and its end one for its run and time", () => {
    expect(runStartedId("toolu_1")).toBe(runStartedId("toolu_1"));
    expect(runStartedId("toolu_2")).not.toBe(runStartedId("toolu_1"));
    const at = "2026-12-02T22:00:00Z";
    const id = runEndedId("toolu_1", at);
    expect(runEndedId("toolu_1", "2026-12-02T22:00:00.000Z")).toBe(id);
    expect(runEndedId("toolu_2", at)).not.toBe(id);
    expect(runEndedId("toolu_1", "2026-12-02T22:00:01Z")).not.toBe(id);
    expect(runEndedId("toolu_1", at)).not.toBe(runStartedId("toolu_1"));
  });

  it("reads a ticket's home from its repository and key", () => {
    expect(homeOf("acme/api", "acme/app#12")).toEqual({
      repo: "acme/app",
      ticket: "12",
    });
    expect(homeOf("acme/api", "PROJ-12")).toEqual({
      repo: "acme/api",
      ticket: "PROJ-12",
    });
  });
});

describe("a ticket state's event", () => {
  const idsOf = (
    states: {
      key: string;
      state: "open" | "completed" | "not planned";
      at: string;
    }[],
    repo = "acme/widgets",
  ) =>
    stateEvents(states, {
      type: "github",
      repo,
      home: () => "acme/widgets",
      ids: { ticketStateId, readyId },
    }).map((e) => e.id);
  const one = {
    key: "4",
    state: "completed" as const,
    at: "2026-11-02T09:00:00Z",
  };

  it("has one ID for its ticket's home, state, and start, whichever repository sends it", () => {
    const [id] = idsOf([one]);
    expect(idsOf([{ ...one, at: "2026-11-02T09:00:00.000Z" }])).toEqual([id]);
    expect(idsOf([one], "acme/other")).toEqual([id]);
  });

  it("has another ID when the ticket, state, or start differs", () => {
    const [id] = idsOf([one]);
    expect(idsOf([{ ...one, key: "5" }])[0]).not.toBe(id);
    expect(idsOf([{ ...one, state: "not planned" }])[0]).not.toBe(id);
    expect(idsOf([{ ...one, at: "2026-11-02T09:00:01Z" }])[0]).not.toBe(id);
  });
});

describe("the session an agent is sent as", () => {
  it("is a UUID, the same for the same session and run, and another for any other", () => {
    const id = agentSessionId("s1", "toolu_1");

    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(agentSessionId("s1", "toolu_1")).toBe(id);
    expect(agentSessionId("s2", "toolu_1")).not.toBe(id);
    expect(agentSessionId("s1", "toolu_2")).not.toBe(id);
  });
});
