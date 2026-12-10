#!/usr/bin/env node
// Runs the ratchet hooks listed in ratchets.json for Claude Code (PreToolUse on every shell tool).
// Each script reads `tool_input.command` and prints {"permission":"allow"|"deny"}.
// A deny (exit 2 or {"permission":"deny"}) blocks the command and its message goes to stderr,
// which Claude Code shows to the agent.
// A hook that crashes, cannot start, prints nothing or no verdict, or does not answer within the
// runner's limit is treated as a deny.
// A command from another shell than Bash is checked twice: as written, and rewritten to the Bash
// spellings the scripts match (shell-command.mjs). Either reading can deny it.
// Every hook runs for every reading, all at the same time; the reason shown is that of the first
// deny in list order (readings first, then the list), whichever answered first.
// Anything this runner cannot do is a deny: any other exit code would let the command run.
// Each hook's verdict on each reading is also written to the Hook log (lib/hook-log.mjs) before
// the runner answers: allow, deny (a deny verdict, whatever the exit code) or no-verdict (a
// timeout, a spawn error, no readable verdict, or an allow with a non-zero exit). The log changes
// no answer: it is loaded apart from the other modules and every error in it is ignored.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Claude Code lets a command hook run 600 s by default and lets the tool run when it times out
// (https://code.claude.com/docs/en/hooks, read 2026-12-06): the runner must answer well before.
// 20 s was too short for a Windows machine running the hook tests: ordinary commands were denied.
// KC_RATCHET_TIMEOUT_MS can only lower it.
const LIMIT_MS = 60_000;

function deny(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

process.on("uncaughtException", (error) => deny(`Ratchet runner failed: ${error.message}`));
process.on("unhandledRejection", (error) => deny(`Ratchet runner failed: ${error?.message}`));

/**
 * One hook on one reading: `reason` is null when it allows, else the reason it denies; `verdict`
 * and `said` (what the Hook log holds as its reason) say which kind of stop it was, and `ms` how
 * long it took from spawn to its end.
 */
function judge({ bash, script, path, reading, label, root, limit }) {
  return new Promise((resolve) => {
    let stdout = "";
    let done = false;
    const finish = (reason, verdict = "no-verdict", said = reason) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve({
          script,
          label,
          reason,
          verdict,
          said,
          ms: Math.round(performance.now() - started),
        });
      }
    };
    const started = performance.now();
    const child = spawn(bash, [path], { cwd: root, stdio: ["pipe", "pipe", "ignore"] });
    const timer = setTimeout(() => {
      child.kill();
      finish(`Ratchet hook did not answer within ${limit / 1000} s: ${script}`);
    }, limit);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.on("error", () => finish(`Ratchet hook gave no verdict: ${script}`));
    child.on("close", (status) => {
      let verdict = null;
      try {
        verdict = JSON.parse(stdout.trim().split("\n").pop() ?? "");
      } catch {
        // fall through: no verdict is a deny
      }
      const message = typeof verdict?.agent_message === "string" ? verdict.agent_message : "";
      if (status === 0 && verdict?.permission === "allow") {
        finish(null, "allow", "");
      } else if (verdict?.permission === "deny") {
        finish(message || `Ratchet hook gave no verdict: ${script}`, "deny", message);
      } else {
        finish(message || `Ratchet hook gave no verdict: ${script}`);
      }
    });
    child.stdin.on("error", () => {
      // a hook that does not read its input is judged by its verdict
    });
    child.stdin.end(reading);
  });
}

let hookLog = null;
try {
  hookLog = await import("./lib/hook-log.mjs");
} catch {
  // a missing or broken Hook log changes no verdict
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

  const lowered = Number(process.env.KC_RATCHET_TIMEOUT_MS);
  const limit = lowered > 0 ? Math.min(lowered, LIMIT_MS) : LIMIT_MS;
  const judged = await Promise.all(
    readings.flatMap((reading, index) =>
      ratchets.map((script) =>
        judge({
          bash,
          script,
          path: join(here, script),
          reading,
          label: index === 0 ? "once" : "twice",
          root,
          limit,
        }),
      ),
    ),
  );
  try {
    const call = hookLog?.describe(payload);
    for (const { script, label, verdict, said, ms } of judged) {
      hookLog?.record({
        ...call,
        event: "PreToolUse",
        hook: script,
        reading: label,
        verdict,
        ms,
        reason: said,
      });
    }
  } catch {
    // a missing or broken Hook log changes no verdict
  }
  const found = judged.find((one) => one.reason !== null);
  if (found !== undefined) {
    deny(found.reason);
  }
} catch (error) {
  deny(`Ratchet runner failed: ${error.message}`);
}
