// What a hook is given on standard input. It imports nothing, so a hook can
// read its input before the checkout's dependencies are installed.

/** What a hook was given on standard input, or nothing at a terminal. */
export const readInput = async (): Promise<string> => {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
};
