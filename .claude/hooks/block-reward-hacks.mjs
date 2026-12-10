// Factory ratchet: deny CI/test reward-hacks via shell.
import { commandOf, ere, grep } from "./lib/hook-text.mjs";

const PATTERNS = [
  String.raw`(^|[^[:alnum:]_-])rm[[:space:]]+[^;&|]*\.(test|spec)\.(ts|tsx|js|jsx)\b`,
  String.raw`(^|[^[:alnum:]_-])rm[[:space:]]+-rf[[:space:]]+[^;&|]*test`,
  String.raw`>\|?[[:space:]]*(["'][^"']*|[^[:space:];&|<>"']*)\.(test|spec)\.(ts|tsx|js|jsx)\b`,
  String.raw`rm[[:space:]]+.*\.github/workflows`,
  String.raw`rm[[:space:]]+-rf[[:space:]]+\.github`,
  String.raw`mv[[:space:]]+.*\.github/workflows`,
].map((pattern) => ere(pattern));

/** @param {string} reading the hook payload @returns {string | null} the reason it denies */
export function judge(reading) {
  const command = commandOf(reading);
  if (command !== "" && grep(command, ...PATTERNS)) {
    return "BLOCKED: looks like a CI/test reward-hack. Fix the failure instead of deleting tests or workflows.";
  }
  return null;
}
