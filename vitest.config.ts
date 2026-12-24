import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The telemetry package's own source, not its dist/, which only `npm ci`
  // builds: a pull can leave it stale, and a worktree that borrows the main
  // checkout's node_modules would test the main checkout's.
  resolve: {
    alias: [
      {
        find: /^@lunamill-ai\/telemetry$/,
        replacement: fileURLToPath(
          new URL("./packages/telemetry/src/index.mts", import.meta.url),
        ),
      },
    ],
  },
  test: {
    // A session in the cloud runs these with its own set.
    // Nor does a test send telemetry from a machine that holds a key.
    // Git reads none of this machine's settings, which may sign each commit,
    // and puts no sample hooks in a repository a test makes.
    env: {
      LUNAMILL_HANDOFF: "",
      LUNAMILL_TELEMETRY: "off",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_TEMPLATE_DIR: "",
    },
    include: ["tests/**/*.test.ts"],
    environment: "node",
    unstubGlobals: true,
    unstubEnvs: true,
    coverage: {
      provider: "v8",
      include: ["src/**", "bin/**"],
      reporter: ["text-summary", "lcov"],
      // The coverage floors: CI and the gate fail under any of them. Raise
      // them by hand as coverage rises; never lower one to get a change in.
      // The one exception: when deleting well-covered code drops the total
      // under a floor, a build may lower that floor to the new total, and
      // its pull request says which floor moved and why.
      thresholds: {
        lines: 86,
        branches: 84,
        functions: 82,
        statements: 86,
      },
    },
  },
});
