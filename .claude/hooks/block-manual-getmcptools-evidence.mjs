// Factory ratchet (KIT-17): deny forging GetMcpTools catalog evidence files.
// Evidence must come from scripts/record-getmcptools-evidence.sh after an in-session GetMcpTools call.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

const RECORDER = ere(String.raw`scripts/record-getmcptools-evidence\.sh`);
const EVIDENCE = ere(String.raw`\.cursor/getmcptools-evidence/`);

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (command === "" || grep(command, RECORDER) || !grep(command, EVIDENCE)) {
    return null;
  }
  return "BLOCKED: do not write .cursor/getmcptools-evidence/ manually. Pipe this session's GetMcpTools JSON through scripts/record-getmcptools-evidence.sh <server>.";
}
