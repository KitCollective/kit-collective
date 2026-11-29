import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    fileParallelism: false,
    poolOptions: { threads: { singleThread: true } },
    // A hook resets and migrates a database, and the package suites run side by side in CI: the
    // limits catch a hang, not a busy machine.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
