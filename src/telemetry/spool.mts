// The events waiting to be sent: one file per event, so a command that adds
// one never races another that is sending. Kept for 30 days and 10 MB at
// most, the oldest dropped first, so a long outage is caught up once the
// API is back.
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { TelemetryEvent } from "@lunamill-ai/telemetry";

export const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
export const KEEP_BYTES = 10 * 1024 * 1024;

/** What the last send, and the last event not recorded, left behind. */
export type SendState = {
  /** Sends in a row that failed. */
  failures: number;
  /** When to try again, in ms since the epoch; 0 for now. */
  next: number;
  lastError: string | null;
  lastSent: string | null;
  /** Why the last event was not recorded, until one is: anything but a
   * refusal by the schema, which `refused` keeps. */
  notRecorded: string | null;
  /** Each event type the schema refused, with why, until one of that type
   * is recorded. */
  refused: Record<string, string>;
};

const NO_STATE: SendState = {
  failures: 0,
  next: 0,
  lastError: null,
  lastSent: null,
  notRecorded: null,
  refused: {},
};

export type Queued = { file: string; event: TelemetryEvent; bytes: number };

/** Events this process added, so those added in one millisecond keep
 * their order. */
let added = 0;

export class Spool {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  private get events() {
    return join(this.dir, "events");
  }

  add(event: TelemetryEvent, now: number): void {
    mkdirSync(this.events, { recursive: true, mode: 0o700 });
    // Written under another name and renamed into place, so list() in
    // another command never reads a file half written and drops it.
    const seq = String(added++).padStart(9, "0");
    const file = join(this.events, `${now}-${seq}-${event.id}.json`);
    writeFileSync(`${file}.tmp`, JSON.stringify(event), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  }

  /** The events waiting, oldest first. A file that cannot be read is
   * dropped. */
  list(): Queued[] {
    let names: string[];
    try {
      names = readdirSync(this.events).filter((n) => n.endsWith(".json"));
    } catch {
      return [];
    }
    names.sort(
      (a, b) =>
        parseInt(a, 10) - parseInt(b, 10) || (a < b ? -1 : a > b ? 1 : 0),
    );
    const queued: Queued[] = [];
    for (const name of names) {
      const file = join(this.events, name);
      try {
        const text = readFileSync(file, "utf8");
        queued.push({
          file,
          event: JSON.parse(text) as TelemetryEvent,
          bytes: text.length,
        });
      } catch {
        rmSync(file, { force: true });
      }
    }
    return queued;
  }

  remove(files: string[]): void {
    for (const file of files) rmSync(file, { force: true });
  }

  /** Drops every event that waits, with what the last send that failed left
   * behind, and returns how many it dropped. */
  clear(): number {
    const queued = this.list();
    this.remove(queued.map((q) => q.file));
    const state = this.state();
    if (state.failures > 0 || state.next > 0 || state.lastError !== null)
      this.saveState({ ...state, failures: 0, next: 0, lastError: null });
    return queued.length;
  }

  /** Drops events older than 30 days, then the oldest past 10 MB. */
  prune(now: number): void {
    const queued = this.list();
    let bytes = queued.reduce((sum, q) => sum + q.bytes, 0);
    const drop: string[] = [];
    for (const q of queued) {
      const old = now - statSync(q.file).mtimeMs > KEEP_MS;
      if (old || bytes > KEEP_BYTES) {
        drop.push(q.file);
        bytes -= q.bytes;
      }
    }
    this.remove(drop);
  }

  state(): SendState {
    try {
      return {
        ...NO_STATE,
        ...(JSON.parse(
          readFileSync(join(this.dir, "state.json"), "utf8"),
        ) as Partial<SendState>),
      };
    } catch {
      return { ...NO_STATE };
    }
  }

  saveState(state: SendState): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    writeFileSync(join(this.dir, "state.json"), JSON.stringify(state), {
      mode: 0o600,
    });
  }
}
