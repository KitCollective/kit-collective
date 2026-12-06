#!/usr/bin/env node
// Runs the ratchet hooks listed in ratchets.json, in order, for Claude Code (PreToolUse on every
// shell tool). Each script reads `tool_input.command` and prints {"permission":"allow"|"deny"}.
// A deny (exit 2 or {"permission":"deny"}) blocks the command and its message goes to stderr,
// which Claude Code shows to the agent.
// A hook that crashes or prints nothing is treated as a deny.
// A command from another shell than Bash is checked twice: as written, and rewritten to the Bash
// spellings the scripts match (shell-command.mjs). Either reading can deny it.
// Anything this runner cannot do is a deny: any other exit code would let the command run.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function deny(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

try {
  const { normalizeShellCommand, resolveBash, SHELL_TOOLS } = await import("./shell-command.mjs");
  const here = dirname(fileURLToPath(import.meta.url));
  const root = join(here, "..", "..");
  const input = readFileSync(0, "utf8");
  const payload = JSON.parse(input);

  const readings = [input];
  const command = payload.tool_input?.command;
  if (SHELL_TOOLS.includes(payload.tool_name) && payload.tool_name !== "Bash" && command) {
    const rewritten = normalizeShellCommand(command);
    if (rewritten !== command) {
      readings.push(
        JSON.stringify({ ...payload, tool_input: { ...payload.tool_input, command: rewritten } }),
      );
    }
  }

  const bash = resolveBash({
    platform: process.platform,
    env: process.env,
    exists: existsSync,
    gitExecPath: () => spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() ?? "",
  });
  if (!bash) {
    deny("Ratchet runner found no Git bash. Set CLAUDE_CODE_GIT_BASH_PATH to its bash.exe.");
  }

  /** @type {{ ratchets: string[] }} */
  const { ratchets } = JSON.parse(readFileSync(join(here, "ratchets.json"), "utf8"));
  if (!Array.isArray(ratchets) || ratchets.length === 0) {
    deny("Ratchet runner found an empty hook list in .claude/hooks/ratchets.json.");
  }

  for (const reading of readings) {
    for (const script of ratchets) {
      const result = spawnSync(bash, [join(here, script)], {
        cwd: root,
        input: reading,
        encoding: "utf8",
      });
      let verdict = { permission: "", agent_message: "" };
      try {
        verdict = JSON.parse(result.stdout.trim().split("\n").pop() ?? "");
      } catch {
        // fall through: no verdict is a deny
      }
      if (result.status === 0 && verdict.permission === "allow") {
        continue;
      }
      deny(verdict.agent_message || `Ratchet hook gave no verdict: ${script}`);
    }
  }
} catch (error) {
  deny(`Ratchet runner failed: ${error.message}`);
}
