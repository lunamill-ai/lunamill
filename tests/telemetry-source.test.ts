// The tests read the telemetry package's own source, not a dist/ that only
// `npm ci` builds and a pull can leave stale.
import { describe, expect, it } from "vitest";
import * as byName from "@lunamill-ai/telemetry";
import * as source from "../packages/telemetry/src/index.mts";

describe("@lunamill-ai/telemetry in the tests", () => {
  it("is this checkout's packages/telemetry/src/index.mts", () => {
    expect(byName.validateEvent).toBe(source.validateEvent);
  });
});
