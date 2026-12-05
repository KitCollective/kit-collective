#!/usr/bin/env node
// SessionStart check for the links into `.agents/` (ADR-0082, harness-v2/03). A Windows checkout
// without symbolic links writes each link as a small text file, and the harness then finds no
// skills or specialists. This says so in one line and names the fix. It never blocks: exit 0.
import { lstatSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const LINKS = [".claude/skills", ".claude/agents", ".grok/skills"];

export const FIX =
  "turn on Windows Developer Mode, run `git config core.symlinks true`, then `git checkout -- .claude/skills .claude/agents .grok/skills`";

/** The links under `root` that are not symbolic links: missing, or checked out as a plain file. */
export function brokenLinks(root) {
  return LINKS.filter((link) => {
    try {
      return !lstatSync(join(root, link)).isSymbolicLink();
    } catch {
      return true;
    }
  });
}

export function warning(broken) {
  if (broken.length === 0) return null;
  return `Skills and specialists are not linked: ${broken.join(", ")} ${broken.length === 1 ? "is" : "are"} not a symbolic link into .agents/. Fix: ${FIX}.`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root =
    process.env.CLAUDE_PROJECT_DIR || join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const line = warning(brokenLinks(root));
  if (line) {
    process.stdout.write(
      `${JSON.stringify({
        systemMessage: line,
        hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: line },
      })}\n`,
    );
  }
  process.exit(0);
}
