// What a poller on a server of its own signs in with: a token of its
// organization's app, made from the app's key and renewed before its hour
// ends, or an access token from its environment. No line it gives back
// holds the key or a token.
import { createPrivateKey } from "node:crypto";
import { pollerToken } from "./code-host/github-app.mts";
import { APP_CLIENT_ID, APP_KEY } from "./parts.mts";
import { HttpError } from "./tickets/transport.mts";

export const BOARD_TOKEN = "LUNAMILL_BOARD_TOKEN";
/** How much of a token's hour a pass needs left. */
const LEFT = 10 * 60_000;
const TIMEOUT_MS = 30_000;

export type AppToken = { token: string; endsAt: number };

/** The token to make a pass with, and for one of the app's, when it ends;
 * or why there is none. Throws where the code host gave no token for
 * another reason, which the next pass may not meet. `kept` is the app's
 * token from an earlier pass. */
export async function signInWith(o: {
  serves: string;
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  now: () => number;
  kept?: AppToken;
}): Promise<{ token: string; app?: AppToken } | { reason: string }> {
  const clientId = o.env[APP_CLIENT_ID]?.trim();
  // Some hosts store a variable of several lines with each line's end
  // written out.
  const key = o.env[APP_KEY]?.trim().replaceAll("\\n", "\n");
  if (!clientId || !key) {
    const token = o.env[BOARD_TOKEN]?.trim();
    return token
      ? { token }
      : {
          reason: `nothing to sign in with. Set ${APP_CLIENT_ID} and ${APP_KEY}, or on a personal account ${BOARD_TOKEN}`,
        };
  }
  if (o.kept && o.kept.endsAt - o.now() >= LEFT)
    return { token: o.kept.token, app: o.kept };
  try {
    createPrivateKey(key);
  } catch {
    throw new Error(
      `${APP_KEY} is not a private key. Set it to the whole file the App's page gave, its first and last lines included`,
    );
  }
  try {
    const app = await pollerToken({
      fetch: (input, init) =>
        o.fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }),
      now: o.now,
      app: { clientId, key },
      serves: o.serves,
    });
    return { token: app.token, app };
  } catch (error) {
    if (error instanceof HttpError && error.status === 401)
      return { reason: "GitHub refused the App's key" };
    throw error;
  }
}
