#!/usr/bin/env node
/**
 * How long a shell command waits for the command hooks. A hook ticket runs this before and after
 * its change and shows the medians stay within the limits Nicklas set on 2026-12-07: at most
 * 3.0 s read once and 5.0 s read twice, on a quiet machine.
 *
 * Usage: node scripts/measure-ratchets.mjs [--runs 10] [--extra-hooks N] [--runner <ratchets.mjs>]
 *   Times the ratchet runner on a harmless Bash command (read once) and a harmless PowerShell
 *   command with a backslash path (read twice), then each other PreToolUse command hook of
 *   .claude/settings.json on the Bash command, then each PostToolUse and PostToolUseFailure
 *   command hook that sees Bash: they run after the command, the first on success and the
 *   second on a non-zero exit.
 *   --extra-hooks N  also times a copy of the runner's folder with and without N hooks that only
 *                    read their input and allow, and prints the growth of each median. They are
 *                    modules when the list holds one, else scripts.
 * Exit 1 when the runner does not allow a harmless command: that is no measurement.
 */
import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveBash } from "../.claude/hooks/shell-command.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const READINGS = [
  ["read once (Bash)", "Bash", "ls scripts/tests"],
  ["read twice (PowerShell)", "PowerShell", "Get-ChildItem scripts\\tests"],
];
const EXTRA_HOOK = "cat >/dev/null\nprintf '%s\\n' '{\"permission\":\"allow\"}'\n";
const EXTRA_MODULE =
  "export function judge(reading) {\n  JSON.parse(reading);\n  return null;\n}\n";

function option(argv, name, fallback) {
  const at = argv.indexOf(name);
  return at === -1 ? fallback : argv[at + 1];
}

/** Seconds one run of `node <args>` takes with `payload` on stdin; rejects unless it exits 0. */
function timed(command, args, payload, env = process.env) {
  return new Promise((resolve, reject) => {
    const start = process.hrtime.bigint();
    const child = spawn(command, args, { cwd: ROOT, env, stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (status) => {
      const seconds = Number(process.hrtime.bigint() - start) / 1e9;
      if (status === 0) {
        resolve(seconds);
      } else {
        reject(new Error(`${basename(args.at(-1))} denied the harmless command: ${stderr.trim()}`));
      }
    });
    child.stdin.end(payload);
  });
}

async function series(runs, once) {
  const times = [];
  for (let i = 0; i < runs; i += 1) {
    times.push(await once());
  }
  times.sort((a, b) => a - b);
  const mid = Math.floor(runs / 2);
  const median = runs % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  return { median, worst: times.at(-1), runs };
}

const line = ({ median, worst, runs }) =>
  `median ${median.toFixed(2)} s, worst ${worst.toFixed(2)} s, ${runs} runs`;

const payload = (tool, command, event = "PreToolUse") =>
  JSON.stringify({ hook_event_name: event, tool_name: tool, cwd: ROOT, tool_input: { command } });

async function measureRunner(runner, runs) {
  const medians = [];
  for (const [label, tool, command] of READINGS) {
    const result = await series(runs, () =>
      timed(process.execPath, [runner], payload(tool, command)),
    );
    console.log(`${label} \`${command}\`: ${line(result)}`);
    medians.push(result.median);
  }
  return medians;
}

/** The command hooks of the settings on `event`, other than the ratchet runner, that see Bash. */
function otherHooks(event = "PreToolUse") {
  const settings = JSON.parse(readFileSync(join(ROOT, ".claude/settings.json"), "utf8"));
  return (settings.hooks[event] ?? [])
    .filter((entry) => entry.matcher.split("|").includes("Bash"))
    .flatMap((entry) => entry.hooks)
    .filter((hook) => hook.type === "command" && !hook.command.includes("ratchets.mjs"))
    .map((hook) => hook.command);
}

async function main(argv) {
  const runs = Number(option(argv, "--runs", "10"));
  const runner = option(argv, "--runner", join(ROOT, ".claude/hooks/ratchets.mjs"));
  const extra = Number(option(argv, "--extra-hooks", "0"));
  const listOf = (folder) =>
    JSON.parse(readFileSync(join(folder, "ratchets.json"), "utf8")).ratchets;

  console.log(`hooks: ${listOf(dirname(runner)).length}`);
  console.log(`cores: ${availableParallelism()}`);
  await measureRunner(runner, runs);

  console.log("other command hooks:");
  const shell = resolveBash({
    platform: process.platform,
    env: process.env,
    exists: existsSync,
    gitExecPath: () => spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() ?? "",
  });
  // Run as Claude Code does: the settings' command line, through the shell.
  const timeHook = async (command, event, label) => {
    const name = basename(/[\w.-]+\.mjs/.exec(command)?.[0] ?? command);
    const input = payload("Bash", READINGS[0][2], event);
    const result = await series(runs, () =>
      timed(shell, ["-c", command, name], input, { ...process.env, CLAUDE_PROJECT_DIR: ROOT }),
    );
    console.log(`  ${name}${label}: ${line(result)}`);
  };
  for (const command of otherHooks()) {
    await timeHook(command, "PreToolUse", "");
  }
  console.log("after-command hooks:");
  for (const event of ["PostToolUse", "PostToolUseFailure"]) {
    for (const command of otherHooks(event)) {
      await timeHook(command, event, ` (${event})`);
    }
  }

  if (extra > 0) {
    // The copy sits two folders down, as the runner does, so it finds its list beside it.
    const scratch = realpathSync(mkdtempSync(join(tmpdir(), "measure-ratchets-")));
    const copy = join(scratch, ".claude/hooks");
    try {
      cpSync(dirname(runner), copy, { recursive: true });
      const list = listOf(copy);
      console.log("without extra hooks (copy):");
      const base = await measureRunner(join(copy, basename(runner)), runs);
      // Hooks of the kind the list holds: modules once the runner loads modules (harness-v2/63),
      // scripts for a runner that only starts scripts.
      const scripts = list.every((entry) => entry.endsWith(".sh"));
      const extras = Array.from(
        { length: extra },
        (_, i) => `measure-extra-${i + 1}${scripts ? ".sh" : ""}`,
      );
      for (const name of extras) {
        writeFileSync(
          join(copy, scripts ? name : `${name}.mjs`),
          scripts ? EXTRA_HOOK : EXTRA_MODULE,
        );
      }
      writeFileSync(
        join(copy, "ratchets.json"),
        JSON.stringify({ ratchets: [...list, ...extras] }),
      );
      console.log(`extra hooks: ${extra}`);
      const grown = await measureRunner(join(copy, basename(runner)), runs);
      const sign = (n) => `${n < 0 ? "-" : "+"}${Math.abs(n).toFixed(2)} s`;
      console.log(`growth read once: ${sign(grown[0] - base[0])}`);
      console.log(`growth read twice: ${sign(grown[1] - base[1])}`);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exit(1);
});
