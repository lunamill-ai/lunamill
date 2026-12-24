// Runs a `lunamill` command, or a script, in the test's own process, since
// starting one takes about 200 ms and most tests check only what it does.
// `started` starts one, for what needs a real process: the launcher in
// `bin/`, how Node itself loads the source, and work a command leaves going
// after its last line, which a run in this process does not wait for.
import cp from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { afterEach } from "vitest";

type Env = Record<string, string | undefined>;
type Options = {
  cwd?: string;
  /** Its whole environment, as `spawnSync` takes it. */
  env?: Env;
  input?: string;
};
export type Ran = { status: number; stdout: string; stderr: string };

const CLI = new URL("../src/cli.mts", import.meta.url).href;
const LAUNCHER = fileURLToPath(new URL("../bin/lunamill.js", import.meta.url));
const NOT_AWAITED = "a command run in this process was not awaited";

class Exited extends Error {}

let runs = 0;
let running = false;

// Without this, a test that forgets to wait passes having checked nothing.
afterEach(() => {
  if (running) throw new Error(NOT_AWAITED);
});

/** Sets a property until the function it gives is called. */
function swap(on: object, name: string, value: unknown): () => void {
  const was = Object.getOwnPropertyDescriptor(on, name);
  Object.defineProperty(on, name, {
    value,
    configurable: true,
    writable: true,
  });
  return () => {
    if (was) Object.defineProperty(on, name, was);
    else delete (on as Record<string, unknown>)[name];
  };
}

function setEnv(env: Env) {
  for (const key of Object.keys(process.env)) delete process.env[key];
  for (const [key, value] of Object.entries(env))
    if (value !== undefined) process.env[key] = value;
}

/** Runs a module that does its work as it loads, as `node FILE ARGS` does,
 * and gives what `spawnSync` would. One at a time: it moves the process. */
export async function script(
  href: string,
  args: string[],
  { cwd = process.cwd(), env = process.env, input = "" }: Options = {},
): Promise<Ran> {
  if (running) throw new Error(NOT_AWAITED);
  running = true;
  const ran = { status: 0, stdout: "", stderr: "" };
  const into = (stream: "stdout" | "stderr") => (text: string | Uint8Array) => {
    ran[stream] += typeof text === "string" ? text : Buffer.from(text);
    return true;
  };
  const { readFileSync } = fs;
  const { spawnSync } = cp;
  const before = { cwd: process.cwd(), env: { ...process.env } };
  const wanted = { ...env };
  const exitCode = process.exitCode;
  const swapped = [
    swap(process, "argv", [process.execPath, href, ...args]),
    swap(process, "stdin", Readable.from([input])),
    swap(process, "exit", (code?: number) => {
      process.exitCode = code ?? process.exitCode;
      throw new Exited();
    }),
    ...(["stdout", "stderr"] as const).flatMap((name) => [
      swap(process[name], "write", into(name)),
      swap(process[name], "isTTY", undefined),
    ]),
    // Vitest's own console does not write to the streams.
    ...(
      [
        ["log", "stdout"],
        ["info", "stdout"],
        ["debug", "stdout"],
        ["warn", "stderr"],
        ["error", "stderr"],
      ] as const
    ).map(([name, stream]) =>
      swap(console, name, (...w: unknown[]) =>
        into(stream)(`${w.join(" ")}\n`),
      ),
    ),
    swap(fs, "readFileSync", (file: number, ...rest: []) =>
      file === 0
        ? rest.length > 0
          ? input
          : Buffer.from(input)
        : readFileSync(file, ...rest),
    ),
    // A child given its parent's input and outputs gets this run's.
    swap(cp, "spawnSync", (file: string, words: string[], o: Spawned = {}) => {
      const stdio = o.stdio === "inherit" ? Array(3).fill(o.stdio) : o.stdio;
      if (!Array.isArray(stdio) || !stdio.includes("inherit"))
        return spawnSync(file, words, o);
      const r = spawnSync(file, words, {
        ...o,
        ...(stdio[0] === "inherit" ? { input } : {}),
        stdio: stdio.map((s) => (s === "inherit" ? "pipe" : s)),
      });
      if (stdio[1] === "inherit") ran.stdout += r.stdout;
      if (stdio[2] === "inherit") ran.stderr += r.stderr;
      return r;
    }),
  ];
  try {
    process.chdir(cwd);
    setEnv(wanted);
    process.exitCode = undefined;
    syncBuiltinESMExports();
    // A new query has the module do its work again, and shares the rest.
    await import(/* @vite-ignore */ `${href}?run=${runs++}`);
  } catch (error) {
    if (!(error instanceof Exited)) {
      ran.stderr += `${(error as Error).stack}\n`;
      process.exitCode = 1;
    }
  } finally {
    ran.status = Number(process.exitCode ?? 0);
    for (const back of swapped) back();
    syncBuiltinESMExports();
    process.exitCode = exitCode;
    setEnv(before.env);
    process.chdir(before.cwd);
    running = false;
  }
  return ran;
}
type Spawned = cp.SpawnSyncOptions;

/** `lunamill ARGS`, from this checkout's source. */
export const lunamill = (args: string[], options?: Options) =>
  script(CLI, args, options);

/** `lunamill ARGS` in a process of its own, as a person or a hook runs it. */
export function started(args: string[], options: Options = {}): Ran {
  const r = cp.spawnSync(process.execPath, [LAUNCHER, ...args], {
    ...options,
    encoding: "utf8",
  });
  return { status: r.status ?? 1, stdout: r.stdout, stderr: r.stderr };
}
