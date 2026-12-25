// `lunamill init` on a personal account: the usage of builds in the cloud,
// offered only on a machine that sends its own, with a key of the
// repository's own stored as its secret.
import { describe, expect, it } from "vitest";
import { readCredential } from "../src/lib/credentials.mts";
import { init, type Setup } from "./init-harness";

const QUESTION =
  "Send the usage of builds in the cloud to lunamill.ai, as this machine sends its own? Each session's models, tokens, cost, and outcome, by repository and ticket, never code or prompts. Press Enter for yes:";
const MACHINE_KEY = "lmk_machine";
/** A machine whose telemetry is on, by its key in the environment. */
const SENDING = { LUNAMILL_TELEMETRY_TOKEN: MACHINE_KEY };
const LEFT = "Send the usage of builds in the cloud: run lunamill init again";

/** A personal repository turning the review on, its Claude token already
 * stored and kept, so the only secret left is the usage key. The answers
 * are: keep the token, send usage, go ahead. */
const review = (o: Partial<Setup> = {}) =>
  init({
    env: SENDING,
    secrets: { CLAUDE_CODE_OAUTH_TOKEN: "x" },
    answers: { checkbox: [["review"]], confirm: [false, true, true] },
    ...o,
  });

describe("lunamill init on a personal account, the usage of builds in the cloud", () => {
  it("asks before the plan, Enter answering yes, and names the secret in the plan", async () => {
    const r = review();
    await r.run();
    const at = r.asked.indexOf(`confirm: ${QUESTION}`);
    expect(at).toBeGreaterThan(-1);
    expect(r.asked.indexOf("confirm: Go ahead?")).toBeGreaterThan(at);
    expect(r.fallbacks[QUESTION]).toBe(true);
    expect(r.out.find((l) => l.startsWith("  secrets "))).toContain(
      "LUNAMILL_TELEMETRY_TOKEN",
    );
  });

  it("asks with builds in the cloud on and the review off", async () => {
    const r = review({
      secrets: { CLAUDE_CODE_OAUTH_TOKEN: "x", LUNAMILL_BUILD_TOKEN: "x" },
      answers: { checkbox: [["cloud"]], confirm: [false, true, true] },
    });
    await r.run();
    expect(r.asked).toContain(`confirm: ${QUESTION}`);
    expect(r.requested).toEqual(["GitHub Actions: acme/site"]);
  });

  it("asks lunamill.ai for a key named for the repository, and stores it, never the machine's, and nothing on the machine", async () => {
    const r = review();
    await r.run();
    expect(r.requested).toEqual(["GitHub Actions: acme/site"]);
    const at = r.out.indexOf(
      "Usage of builds in the cloud. Your browser should open this address. If it does not, open it yourself:",
    );
    expect(r.out.slice(at - 1, at + 4)).toEqual([
      "",
      "Usage of builds in the cloud. Your browser should open this address. If it does not, open it yourself:",
      "     https://app.lunamill.ai/activate?code=WDJB-MJHT",
      "   Confirm the code WDJB-MJHT. Waiting up to 15 minutes.",
      "✓ Confirmed by sam. Cloud builds in acme/site report to sam's workspace.",
    ]);
    expect(r.opened).toContain(
      "https://app.lunamill.ai/activate?code=WDJB-MJHT",
    );
    expect(r.runner.secrets.get("LUNAMILL_TELEMETRY_TOKEN")).toBe("lmk_ci");
    expect(
      readCredential({
        tool: "telemetry",
        site: "api.lunamill.ai",
        names: ["LUNAMILL_TELEMETRY_TOKEN"],
        env: { XDG_CONFIG_HOME: r.env.XDG_CONFIG_HOME },
      }),
    ).toEqual({ state: "missing" });
  });

  it.each<[string, Partial<Setup>]>([
    ["holds no key", { env: {} }],
    ["has DO_NOT_TRACK set", { env: { ...SENDING, DO_NOT_TRACK: "1" } }],
    [
      "turns on neither the review nor builds in the cloud",
      { answers: { checkbox: [["signing"]], confirm: [true] } },
    ],
    [
      "sends, in a repository that has the secret",
      {
        secrets: {
          CLAUDE_CODE_OAUTH_TOKEN: "x",
          LUNAMILL_TELEMETRY_TOKEN: "y",
        },
        answers: { checkbox: [["review"]], confirm: [false, true] },
      },
    ],
  ])("asks nothing about usage on a machine that %s", async (_, o) => {
    const r = review(o);
    await r.run();
    expect(r.asked).not.toContain(`confirm: ${QUESTION}`);
    expect(r.requested).toEqual([]);
    expect(r.out.join("\n")).not.toMatch(/usage|lunamill\.ai|TELEMETRY/);
  });

  describe("in a repository whose config turns telemetry off", () => {
    const PRESET = "acme/lunamill-config/quiet";
    const LISTED = `version: 1\nrepository: acme/site\n`;
    const answers = { checkbox: [["review"]], confirm: [false, true] };
    const preset = (telemetry: unknown) => ({
      presets: { [PRESET]: { settings: { telemetry } } },
    });

    it.each<[string, Partial<Setup>]>([
      [
        "in one line of its own file",
        { settings: `${LISTED}telemetry: false\n` },
      ],
      [
        "in a block of its own file",
        { settings: `${LISTED}telemetry:\n  enabled: false\n` },
      ],
      [
        "in a preset its file lists",
        {
          settings: `${LISTED}presets:\n  - ${PRESET}\n`,
          ...preset(false),
        },
      ],
      [
        "in a preset it follows from this first run",
        { argv: ["--preset", PRESET], ...preset({ enabled: false }) },
      ],
    ])("asks nothing about usage, turned off %s", async (_, o) => {
      const r = review({ answers, ...o });
      expect(await r.run()).toBe(0);
      expect(r.asked).toContain("confirm: Go ahead?");
      expect(r.asked).not.toContain(`confirm: ${QUESTION}`);
      expect(r.requested).toEqual([]);
    });

    it("asks when its file turns on again what a preset turns off", async () => {
      const r = review({
        settings: `${LISTED}presets:\n  - ${PRESET}\ntelemetry: true\n`,
        ...preset(false),
      });
      await r.run();
      expect(r.asked).toContain(`confirm: ${QUESTION}`);
    });
  });

  it("asks nothing in an organization's repository", async () => {
    const r = review({
      organization: true,
      organizationSecrets: [
        "CLAUDE_CODE_OAUTH_TOKEN",
        "LUNAMILL_APP_PRIVATE_KEY",
      ],
      organizationVariables: ["LUNAMILL_APP_CLIENT_ID"],
      answers: { checkbox: [["review"]], confirm: [true] },
    });
    await r.run();
    expect(r.asked).not.toContain(`confirm: ${QUESTION}`);
    expect(r.requested).toEqual([]);
  });

  it("stores nothing on a no, and asks for no key", async () => {
    const r = review({
      answers: { checkbox: [["review"]], confirm: [false, false, true] },
    });
    await r.run();
    expect(r.requested).toEqual([]);
    expect(r.runner.secrets.has("LUNAMILL_TELEMETRY_TOKEN")).toBe(false);
  });

  it("says why when the code expires, and leaves the step to do", async () => {
    const r = review({ key: { state: "expired" } });
    await r.run();
    expect(r.out).toContain(
      "✗ The code expired before it was confirmed, so nothing is stored for it. To try again, run lunamill init",
    );
    expect(r.runner.secrets.has("LUNAMILL_TELEMETRY_TOKEN")).toBe(false);
    expect(r.out.some((l) => l.endsWith(LEFT))).toBe(true);
  });

  it("stops as for any secret when the key can't be stored", async () => {
    const r = review({ runnerFails: { setSecret: new Error("HTTP 422") } });
    await expect(r.run()).rejects.toThrow("HTTP 422");
    expect(r.requested).toEqual(["GitHub Actions: acme/site"]);
  });
});
