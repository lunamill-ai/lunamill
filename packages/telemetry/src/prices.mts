// What tokens would cost on the Claude API, at list price. The server
// prices the tokens each event carries with this table, so a price change
// is a server update, not an update of every CLI, and old events can be
// priced again.
//
// Prices per million tokens, from
// https://platform.claude.com/docs/en/about-claude/pricing (read 2026-12-23).
import type { Tokens } from "./schema.mts";

type Rates = Tokens;

/** Haiku 5.5 bills a request whose prompt is over this many tokens at its
 * higher rates. */
const HAIKU_LONG_PROMPT = 100_000;

export const PRICES: Record<string, Rates | { short: Rates; long: Rates }> = {
  "claude-fable-5-2": {
    input: 8,
    cacheWrite5m: 10,
    cacheWrite1h: 16,
    cacheRead: 0.2,
    output: 40,
  },
  "claude-opus-5-6": {
    input: 4,
    cacheWrite5m: 5,
    cacheWrite1h: 8,
    cacheRead: 0.2,
    output: 20,
  },
  "claude-opus-5-5": {
    input: 4,
    cacheWrite5m: 5,
    cacheWrite1h: 8,
    cacheRead: 0.2,
    output: 20,
  },
  "claude-sonnet-5-6": {
    input: 2,
    cacheWrite5m: 2.5,
    cacheWrite1h: 4,
    cacheRead: 0.1,
    output: 10,
  },
  "claude-sonnet-5-5": {
    input: 2,
    cacheWrite5m: 2.5,
    cacheWrite1h: 4,
    cacheRead: 0.1,
    output: 10,
  },
  "claude-sonnet-5": {
    input: 2,
    cacheWrite5m: 2.5,
    cacheWrite1h: 4,
    cacheRead: 0.2,
    output: 10,
  },
  "claude-haiku-5-5": {
    short: {
      input: 0.1,
      cacheWrite5m: 0.125,
      cacheWrite1h: 0.2,
      cacheRead: 0.01,
      output: 0.5,
    },
    long: {
      input: 0.5,
      cacheWrite5m: 0.625,
      cacheWrite1h: 1,
      cacheRead: 0.05,
      output: 2.5,
    },
  },
};

/** A model name as the table keys it: without a date or a context suffix,
 * such as `claude-opus-5-5-20261001` or `claude-opus-5-5[1m]`. */
export function priceKey(model: string): string {
  return model.replace(/\[[^\]]*\]$/, "").replace(/-\d{8}$/, "");
}

const promptTokens = (t: Tokens) =>
  t.input + t.cacheWrite5m + t.cacheWrite1h + t.cacheRead;

/** The tokens' list price in dollars, or null for a model with no price.
 * Tokens summed over many requests are priced as one: Haiku's long-prompt
 * rate is then a guess, which the per-request price the CLI sends avoids. */
export function listPrice(model: string, t: Tokens): number | null {
  const entry = PRICES[priceKey(model)];
  if (!entry) return null;
  const rates =
    "short" in entry
      ? promptTokens(t) > HAIKU_LONG_PROMPT
        ? entry.long
        : entry.short
      : entry;
  return (
    (t.input * rates.input +
      t.cacheWrite5m * rates.cacheWrite5m +
      t.cacheWrite1h * rates.cacheWrite1h +
      t.cacheRead * rates.cacheRead +
      t.output * rates.output) /
    1_000_000
  );
}
