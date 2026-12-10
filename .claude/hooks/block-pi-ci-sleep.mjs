// Factory ratchet: deny sleeping or polling GitHub checks from the shell.
// The harness waits for required checks. A Desktop session waits with the one sanctioned
// command, `node scripts/wait-for-checks.mjs <pr>` (ADR-0050), which polls inside the process.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

const MESSAGE =
  "BLOCKED: do not sleep or poll GitHub. The harness waits for required checks. Take one gh pr checks snapshot, or wait with the one blocking command: node scripts/wait-for-checks.mjs <pr> (run it in the background to keep working; exit 0 green, 1 red, 2 timeout, 3 not mergeable).";

const CHECKS = ere(String.raw`gh[[:space:]]+pr[[:space:]]+checks`);
const WATCH = ere(String.raw`--watch`);
const SLEEP = ere(String.raw`sleep[[:space:]]+[0-9]+`);
const LONG_SLEEP = ere(String.raw`sleep[[:space:]]+([1-9][0-9]+|10)(s|[[:space:]]|$)`);
const LOOP = ere(String.raw`(for|while)[[:space:]]`);

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (command === "") {
    return null;
  }
  const checks = grep(command, CHECKS);
  if (
    (checks && grep(command, WATCH)) ||
    (grep(command, SLEEP) && checks) ||
    grep(command, LONG_SLEEP) ||
    (grep(command, LOOP) && checks)
  ) {
    return MESSAGE;
  }
  return null;
}
