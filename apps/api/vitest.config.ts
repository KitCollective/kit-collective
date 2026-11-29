import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";
import { ShardSequencer } from "./tests/helpers/shard-sequencer";

// Test files run in parallel, one database per worker (tests/global-setup.ts).
const workers = Number(process.env.API_TEST_WORKERS) || Math.min(4, availableParallelism());

export default defineConfig({
  test: {
    globalSetup: ["./tests/global-setup.ts"],
    setupFiles: ["./tests/setup.ts"],
    // CI splits the suite over two runners by measured time, not by file name.
    sequence: { sequencer: ShardSequencer },
    pool: "forks",
    poolOptions: { forks: { minForks: 1, maxForks: workers } },
    // A hook resets and migrates a database, and a loaded machine runs a test several times
    // slower than CI: the limits catch a hang, not a slow machine.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
