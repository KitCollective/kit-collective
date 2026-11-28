import { defineConfig } from "vitest/config";

// Integrationstestene nulstiller én database, så filerne køres efter hinanden.
export default defineConfig({
  test: {
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
