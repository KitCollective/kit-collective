#!/usr/bin/env node
// Runs the command hooks in .cursor/hooks.json for Claude Code (PreToolUse on every shell tool),
// so both tools share one set of ratchet scripts. The scripts already read
// `tool_input.command`. A deny (exit 2 or {"permission":"deny"}) blocks the command
// and its message goes to stderr, which Claude Code shows to the agent.
// A hook that crashes or prints nothing is treated as a deny, as in Cursor (failClosed).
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
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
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

  /** @type {{ hooks?: { beforeShellExecution?: { command: string }[] } }} */
  const config = JSON.parse(readFileSync(join(root, ".cursor", "hooks.json"), "utf8"));
  const hooks = config.hooks?.beforeShellExecution ?? [];

  for (const reading of readings) {
    for (const hook of hooks) {
      const result = spawnSync(bash, ["-c", hook.command], {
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
      deny(verdict.agent_message || `Ratchet hook gave no verdict: ${hook.command}`);
    }
  }
} catch (error) {
  deny(`Ratchet runner failed: ${error.message}`);
}
