// Factory ratchet (KIT-34): deny forging seed development proof output files.
// Evidence must come from scripts/record-seed-development-proof.sh after a real run.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

const RECORDER = ere(String.raw`scripts/record-seed-development-proof\.sh`);
const PROOF = ere(String.raw`seed/mcp/proof-output/`);

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (command === "" || grep(command, RECORDER) || !grep(command, PROOF)) {
    return null;
  }
  return "BLOCKED: do not write seed/mcp/proof-output/ manually. Run scripts/record-seed-development-proof.sh and attach its output to the pull request as evidence.";
}
