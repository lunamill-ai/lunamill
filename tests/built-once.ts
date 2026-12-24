// A folder each test starts from, such as a repository and its clone, built
// once for the file and copied, since `git` takes many starts to build one.
import { cpSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

/** Gives what puts the folder as `build` left it at one path, which stays
 * the same, so an address `build` wrote, such as a clone's remote, still
 * holds. `build` runs once: what is not in the folder and changes in a test
 * is not its to set. */
export function builtOnce<T>(
  prefix: string,
  build: (dir: string) => T,
): () => T {
  let made: { value: T; dir: string; kept: string } | null = null;
  const copy = (from: string, to: string) =>
    cpSync(from, to, {
      recursive: true,
      preserveTimestamps: true,
      verbatimSymlinks: true,
    });
  afterAll(() => {
    for (const at of made ? [made.dir, made.kept] : [])
      rmSync(at, { recursive: true, force: true });
  });
  return () => {
    if (made) {
      rmSync(made.dir, { recursive: true, force: true });
      copy(made.kept, made.dir);
    } else {
      const dir = mkdtempSync(join(realpathSync(tmpdir()), prefix));
      const kept = `${dir}-kept`;
      const value = build(dir);
      copy(dir, kept);
      made = { value, dir, kept };
    }
    return made.value;
  };
}
