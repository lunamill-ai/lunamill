// What a poller on a server of its own signs in with. GitHub is a stubbed
// `fetch`, the clock is the test's own, and the key is made for the run.
import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { hosted, type Deps, type State } from "../src/poller.mts";
import { signInWith } from "../src/poller-sign-in.mts";

const NOW = Date.parse("2026-12-21T10:00:00Z");
const MINUTE = 60_000;
const KEY = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
}).privateKey;
const APP = {
  LUNAMILL_APP_CLIENT_ID: "Iv23client",
  LUNAMILL_APP_PRIVATE_KEY: KEY,
};

/** GitHub, which makes token `ghs_1`, then `ghs_2`, each for an hour, and
 * answers `refuse` in place of the installation. */
function github(refuse?: () => Response) {
  const calls: { url: string; auth: string; body: unknown }[] = [];
  let now = NOW;
  let made = 0;
  const run = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace("https://api.github.com/", "");
    calls.push({
      url,
      auth: new Headers(init?.headers).get("authorization") ?? "",
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    if (url.endsWith("/installation"))
      return refuse?.() ?? new Response(JSON.stringify({ id: 7 }));
    if (url === "app/installations/7/access_tokens")
      return new Response(
        JSON.stringify({
          token: `ghs_${++made}`,
          expires_at: new Date(now + 60 * MINUTE).toISOString(),
        }),
      );
    return new Response(JSON.stringify({ message: "Bad credentials" }), {
      status: 401,
    });
  }) as typeof fetch;
  return {
    calls,
    fetch: run,
    now: () => now,
    pass: (minutes: number) => void (now += minutes * MINUTE),
  };
}

describe("what the poller you host signs in with", () => {
  it.each([
    ["acme", "orgs/acme/installation"],
    ["acme/billing", "repos/acme/billing/installation"],
  ])("is the app's token for all of %s's owner", async (serves, asked) => {
    const g = github();

    const signed = await signInWith({
      ...g,
      serves,
      env: { ...APP, LUNAMILL_BOARD_TOKEN: "ghp_mine" },
    });

    expect(signed).toMatchObject({ token: "ghs_1" });
    expect(g.calls.map(({ url, body }) => ({ url, body }))).toEqual([
      { url: asked, body: null },
      {
        url: "app/installations/7/access_tokens",
        body: {
          permissions: {
            organization_projects: "read",
            contents: "read",
            pull_requests: "read",
            issues: "write",
            actions: "write",
          },
        },
      },
    ]);
  });

  it.each([
    ["no client ID", { ...APP, LUNAMILL_APP_CLIENT_ID: " " }],
    ["no key", { ...APP, LUNAMILL_APP_PRIVATE_KEY: "" }],
  ])("is the access token with %s", async (_what, env) => {
    const g = github();

    expect(
      await signInWith({
        ...g,
        serves: "acme",
        env: { ...env, LUNAMILL_BOARD_TOKEN: " ghp_mine " },
      }),
    ).toEqual({ token: "ghp_mine" });
    expect(g.calls).toEqual([]);
  });

  it("takes a key whose line ends are written out", async () => {
    const env = {
      ...APP,
      LUNAMILL_APP_PRIVATE_KEY: KEY.replaceAll("\n", "\\n"),
    };

    expect(
      await signInWith({ ...github(), serves: "acme", env }),
    ).toMatchObject({ token: "ghs_1" });
  });

  it("keeps the app's token until less than 10 minutes are left", async () => {
    const g = github();
    const signIn = async (kept?: { token: string; endsAt: number }) => {
      const r = await signInWith({ ...g, serves: "acme", env: APP, kept });
      return "app" in r ? r.app : undefined;
    };
    const first = await signIn();
    g.pass(50);
    const second = await signIn(first);
    g.pass(1);
    const third = await signIn(second);

    expect([first, second, third].map((t) => t?.token)).toEqual([
      "ghs_1",
      "ghs_1",
      "ghs_2",
    ]);
  });
});

describe("a pass that can't sign in", () => {
  function poller(
    g: ReturnType<typeof github>,
    env: Record<string, string> = APP,
  ) {
    const logs: string[] = [];
    const d: Deps = {
      repository: "acme/billing",
      fetch: g.fetch,
      now: g.now,
      env,
      log: (line) => logs.push(line),
      marker: () => "st_1",
    };
    const state: State = { failuresInARow: 0, lastHeartbeat: NOW };
    return { logs, state, pass: () => hosted(d, state) };
  }

  it("says GitHub refused the key, once, and counts each pass", async () => {
    const p = poller(github(() => new Response("{}", { status: 401 })));

    await p.pass();
    await p.pass();

    expect(p.logs).toEqual(["not polling: GitHub refused the App's key"]);
    expect(p.state.failuresInARow).toBe(2);
  });

  it("logs any other refusal with GitHub's reason, and counts it", async () => {
    const p = poller(
      github(
        () =>
          new Response(JSON.stringify({ message: "Server is on fire" }), {
            status: 500,
          }),
      ),
    );

    await p.pass();

    expect(p.logs).toEqual([
      expect.stringMatching(/^read failed \(1 in a row\): .*Server is on fire/),
    ]);
    expect(p.state.failuresInARow).toBe(1);
  });

  it("names the variable that holds no key, and never what it holds", async () => {
    const p = poller(github(), {
      ...APP,
      LUNAMILL_APP_PRIVATE_KEY: "hunter2-not-a-key",
    });

    await p.pass();

    expect(p.logs).toHaveLength(1);
    expect(p.logs[0]).toContain(
      "LUNAMILL_APP_PRIVATE_KEY is not a private key",
    );
    expect(p.logs[0]).not.toContain("hunter2");
  });

  it("makes a new token after GitHub refuses the one it has, and logs none of them", async () => {
    const g = github();
    const p = poller(g);

    await p.pass();
    await p.pass();

    const made = g.calls.filter((c) => c.url.endsWith("access_tokens"));
    expect(made).toHaveLength(2);
    expect(g.calls.some((c) => c.auth === "Bearer ghs_2")).toBe(true);
    expect(p.logs).toHaveLength(2);
    expect(p.logs.join("\n")).not.toMatch(/ghs_|PRIVATE KEY|eyJ/);
  });
});
