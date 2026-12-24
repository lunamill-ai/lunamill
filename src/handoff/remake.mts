// Makes the commits a session handed over again as the organization's app,
// through the code host's API, which is how the code host signs them. Git
// reads the clone here, and checks nothing out.
import type { CodeHost } from "../code-host/types.mts";
import { statusOf } from "../tickets/transport.mts";
import { AUTHOR } from "./index.mts";

export type Remake = {
  codeHost: Pick<CodeHost, "commitTree" | "advance">;
  /** Runs git in the clone, with a text on its standard input. */
  git(args: string[], input?: string): string;
  /** Pushes one refspec from the clone. */
  pushRef(refspec: string): void;
  /** The session's newest commit, and the one it was handed. */
  tip: string;
  base: string;
  defaultBranch: string;
  /** The branch that is made at the new commits, or moved to them. */
  branch: string;
  sleep(ms: number): Promise<unknown>;
  out(line: string): void;
};

/** Each commit's ID as the session had it, and its new one. */
export type NewIds = ReadonlyMap<string, string>;

const TRIES = 4;
const RETRY_MS = 15 * 1000;

/** Makes a call again while the code host gives no answer, or fails. */
async function tried<T>(
  o: Pick<Remake, "sleep">,
  call: () => T | Promise<T>,
): Promise<T> {
  for (let left = TRIES - 1; ; left--)
    try {
      return await call();
    } catch (error) {
      const status = statusOf(error);
      if (left === 0 || (status !== null && status < 500)) throw error;
      await o.sleep(RETRY_MS);
    }
}

/** The text with each of the session's commit IDs in it, whole or cut to 7
 * characters or more, replaced by the new one, cut to the same length. */
export function withNewIds(text: string, ids: NewIds): string {
  return text.replace(/\b[0-9a-f]{7,40}\b/g, (word) => {
    const named = [...ids].filter(([old]) => old.startsWith(word));
    return named.length === 1 ? named[0][1].slice(0, word.length) : word;
  });
}

/** Makes the commits again and moves the branch to the newest, or throws
 * with the branch as it was. */
export async function remake(o: Remake): Promise<{ tip: string; ids: NewIds }> {
  const { git, codeHost, tip } = o;
  // The files go first, on a ref that is no branch: a rule on branches would
  // refuse the session's unsigned commits.
  const held = `refs/lunamill/${tip}`;
  await tried(o, () => o.pushRef(`${tip}:${held}`));
  try {
    const ids = new Map<string, string>();
    const commits = git([
      ...["rev-list", "--reverse", "--topo-order", tip],
      ...["--not", `refs/heads/${o.defaultBranch}`, o.base],
    ]);
    for (const commit of commits.split("\n").filter(Boolean)) {
      const [tree, parents, ...message] = git([
        ...["log", "-1", "--format=%T%n%P%n%B", commit],
      ]).split("\n");
      const made = {
        message: git(
          [
            ...["interpret-trailers", "--no-divider"],
            ...["--if-exists", "addIfDifferent", "--trailer"],
            `Co-authored-by: ${AUTHOR.name} <${AUTHOR.email}>`,
          ],
          withNewIds(`${message.join("\n").trimEnd()}\n`, ids),
        ).trimEnd(),
        tree,
        parents: parents.split(" ").map((id) => ids.get(id) ?? id),
      };
      ids.set(commit, await tried(o, () => codeHost.commitTree(made)));
    }
    const newest = ids.get(tip)!;
    await tried(o, () => codeHost.advance(o.branch, newest));
    return { tip: newest, ids };
  } finally {
    try {
      await tried(o, () => o.pushRef(`:${held}`));
    } catch (error) {
      o.out(`Could not remove ${held}: ${(error as Error).message}`);
    }
  }
}
