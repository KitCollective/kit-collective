import { defineConfig } from "vitest/config";

// The integration tests reset one database, so the files run one after another.
export default defineConfig({
  test: {
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
