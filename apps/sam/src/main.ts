/**
 * node dist/main.js <event-store-file>
 * Starts Sam with this process's environment and connects to Slack in Socket Mode, then runs until
 * SIGINT or SIGTERM. Exits 1 when the settings, the store or the Slack connection are invalid: a
 * JSON log line, then the reason as text.
 */
import { startSlack } from "./slack/index.js";
import { type Sam, start } from "./start.js";

const dbPath = process.argv[2];
if (!dbPath) {
  process.stderr.write("usage: node dist/main.js <event-store-file>\n");
  process.exit(2);
}

// Until the T3 connection (ENG-61) fills it, the status answer shows the three groups empty.
const emptyStatus = { read: async () => ({ needsYou: [], running: [], doneSinceLast: [] }) };

let sam: Sam | undefined;
try {
  sam = start({ env: process.env, dbPath, sink: (line) => process.stderr.write(`${line}\n`) });
  const slack = await startSlack(sam, { status: emptyStatus });
  const running = sam;
  const stop = async () => {
    await slack.stop();
    running.close();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
} catch (error) {
  sam?.close();
  // start and startSlack throw only text that is safe to show: ConfigError names no value, and a
  // store or connection error is redacted before it is thrown.
  process.stderr.write(`${error instanceof Error ? error.message : "Sam cannot start"}\n`);
  process.exit(1);
}
