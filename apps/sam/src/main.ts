/**
 * node dist/main.js <event-store-file>
 * Starts Sam with this process's environment, then stops: there is nothing to run yet.
 * Exits 1 when the settings or the store are invalid: a JSON log line, then the reason as text.
 */
import { start } from "./start.js";

const dbPath = process.argv[2];
if (!dbPath) {
  process.stderr.write("usage: node dist/main.js <event-store-file>\n");
  process.exit(2);
}

try {
  start({ env: process.env, dbPath, sink: (line) => process.stderr.write(`${line}\n`) }).close();
} catch (error) {
  // start throws only text that is safe to show: ConfigError names no value, and a store error
  // is redacted before it is thrown.
  process.stderr.write(`${error instanceof Error ? error.message : "Sam cannot start"}\n`);
  process.exit(1);
}
