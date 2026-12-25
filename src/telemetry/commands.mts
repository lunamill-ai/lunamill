// `lunamill login`, `logout`, and `telemetry status|show|flush|report`: hidden
// until telemetry is released, so left out of `lunamill --help` and
// docs/reference/cli.md. docs/usage/ documents them, as early access.
//
// `login` runs the OAuth device flow against the API: it prints a code to
// enter at app.lunamill.ai/activate, waits for the sign-in, and keeps the
// ingest key it is given in the credentials file, which a session cannot
// read. The key can only send events.
import { markTaken } from "./sessions.mts";
import { hostname } from "node:os";
import * as say from "../lib/output.mts";
import { removeCredential, writeCredential } from "../lib/credentials.mts";
import { installedVersion } from "../lib/docs-page.mts";
import { post, requestKey, type KeyOutcome } from "./device.mts";
import { loadTelemetry } from "./emit.mts";
import { send } from "./send.mts";
import {
  apiHost,
  apiUrl,
  checkoutSays,
  DASHBOARD,
  KEY_NAME,
  KEY_TOOL,
  maySend,
  SIGNED_IN,
  spoolDir,
  telemetryKey,
  turnedOff,
} from "./settings.mts";
import { Spool } from "./spool.mts";
import { openFromSettings, report, type Reporting } from "./report.mts";

type Env = Record<string, string | undefined>;

export type Deps = {
  env: Env;
  /** Where the command runs, whose checkout's config has its say. */
  cwd: string;
  fetch: typeof fetch;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  out: (line: string) => void;
  err: (line: string) => void;
  load: () => Promise<unknown>;
  open: () => Promise<Reporting>;
};

const defaults = (): Deps => ({
  env: process.env,
  cwd: process.cwd(),
  fetch: globalThis.fetch,
  now: Date.now,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  out: say.plainPrinter(process.stdout),
  err: say.plainPrinter(process.stderr),
  load: loadTelemetry,
  open: openFromSettings,
});

/** Why the config of the checkout at `cwd` keeps telemetry off, as `status`
 * prints it, or null when it does not. */
async function configOff(d: Deps): Promise<string | null> {
  const says = await checkoutSays(d.env, d.cwd);
  if (maySend(says)) return null;
  // The reason ends in a command to run, so no period follows it.
  return says.state === "unreadable"
    ? says.reason
    : "telemetry is false in this repository's config.";
}

const eventCount = (n: number) => `${n} event${n === 1 ? "" : "s"}`;

/** The key in the credentials file, whatever the environment holds. */
const keptKey = (env: Env) => telemetryKey({ ...env, [KEY_NAME]: "" });

/** Asks lunamill.ai to revoke a key this machine no longer uses. Quiet when
 * it can't: the dashboard can revoke it. */
async function revoke(d: Deps, key: string): Promise<void> {
  try {
    await post(d, "/v1/keys/revoke", {}, key);
  } catch {
    // The machine has let go of the key either way.
  }
}

export async function login(d: Deps): Promise<number> {
  let got: KeyOutcome;
  try {
    got = await requestKey(d, hostname(), (s) =>
      d.out(`Open ${s.address} and confirm the code ${s.code}.`),
    );
  } catch {
    d.err(
      `✗ Could not reach ${apiUrl(d.env)}. Check your connection, then run lunamill login again.`,
    );
    return 1;
  }
  switch (got.state) {
    case "key": {
      const earlier = keptKey(d.env);
      writeCredential({
        tool: KEY_TOOL,
        site: apiHost(d.env),
        values: {
          [KEY_NAME]: got.key,
          [SIGNED_IN]: new Date(d.now()).toISOString(),
        },
        env: d.env,
      });
      // After the key is written: an event a running session adds with the
      // earlier key would otherwise go with the new one.
      new Spool(spoolDir(d.env)).clear();
      d.out(
        `✓ Signed in${got.login ? ` as ${got.login}` : ""}. This machine now sends its usage to ${apiHost(d.env)}.`,
      );
      d.out(
        `Once a session ends, its usage shows on your dashboard: ${DASHBOARD}`,
      );
      if (earlier) await revoke(d, earlier.key);
      return 0;
    }
    case "refused":
      d.err(
        `✗ ${got.message ?? "lunamill.ai is not open to this account yet."}`,
      );
      return 1;
    case "failed":
      d.err(
        got.step === "start"
          ? `✗ ${apiUrl(d.env)} did not start a sign-in (${got.reason}).`
          : `✗ ${apiUrl(d.env)} refused the sign-in (${got.reason}).`,
      );
      return 1;
    case "expired":
      d.err(
        "✗ The code expired before it was confirmed. Run lunamill login again.",
      );
      return 1;
  }
}

export async function logout(d: Deps): Promise<number> {
  const site = apiHost(d.env);
  const found = keptKey(d.env);
  if (found) await revoke(d, found.key);
  if (!removeCredential({ tool: KEY_TOOL, site, env: d.env })) {
    d.out(`This machine was not signed in to ${site}.`);
    return 0;
  }
  const dropped = new Spool(spoolDir(d.env)).clear();
  d.out(
    `Signed out of ${site}. This machine sends nothing now.${dropped > 0 ? ` Dropped ${eventCount(dropped)} that ${dropped === 1 ? "was" : "were"} waiting.` : ""}`,
  );
  return 0;
}

export async function telemetry(argv: string[], d: Deps): Promise<number> {
  const spool = new Spool(spoolDir(d.env));
  switch (argv[0]) {
    case "status": {
      const byEnv = turnedOff(d.env);
      const off = byEnv ? `${byEnv}.` : await configOff(d);
      const key = telemetryKey(d.env);
      const state = spool.state();
      const loads =
        !off && key
          ? await d.load().then(
              () => true,
              () => false,
            )
          : true;
      d.out(
        off
          ? `Off: ${off}`
          : !key
            ? "Off: no key. Run lunamill login."
            : !loads
              ? "On, but @lunamill-ai/telemetry can't be loaded, so no event is recorded. Run npm ci in the Lunamill checkout, or reinstall Lunamill."
              : state.notRecorded
                ? `On, but the last event was not recorded: ${state.notRecorded}.`
                : `On: sending to ${apiUrl(d.env)}, with the key from ${key.source === "env" ? KEY_NAME : "lunamill login"}.`,
      );
      if (!off && key && loads)
        for (const type of Object.keys(state.refused).sort())
          d.out(`Refused: ${state.refused[type]}.`);
      d.out(`Waiting to send: ${eventCount(spool.list().length)}.`);
      if (state.lastSent) d.out(`Last sent: ${state.lastSent}.`);
      if (state.lastError) d.out(`Last error: ${state.lastError}.`);
      if (state.next > d.now())
        d.out(`Next try: ${new Date(state.next).toISOString()}.`);
      return 0;
    }
    case "show":
      for (const q of spool.list()) d.out(JSON.stringify(q.event));
      return 0;
    case "flush": {
      const key = telemetryKey(d.env);
      if (turnedOff(d.env) || !key || (await configOff(d))) {
        d.err("✗ Telemetry is off. lunamill telemetry status says why.");
        return 1;
      }
      const sent = await send(
        {
          spool,
          url: apiUrl(d.env),
          key: key.key,
          version: installedVersion(),
          now: d.now,
          fetch: d.fetch,
          timeoutMs: 30_000,
          taken: (events) => markTaken(d.env, events),
        },
        true,
      );
      if (sent.state === "failed") {
        d.err(`✗ ${sent.reason}. Sent ${sent.sent} before it.`);
        return 1;
      }
      d.out(
        sent.state === "sent"
          ? `Sent ${eventCount(sent.events)}.`
          : "Nothing to send.",
      );
      return 0;
    }
    case "report":
      return report(argv.slice(1), d);
    default:
      d.err("Usage: lunamill telemetry status|show|flush|report");
      return 2;
  }
}

export async function run(
  command: "login" | "logout" | "telemetry",
  argv: string[],
  given: Partial<Deps> = {},
): Promise<number> {
  const d = { ...defaults(), ...given };
  if (command === "login") return login(d);
  if (command === "logout") return logout(d);
  return telemetry(argv, d);
}
