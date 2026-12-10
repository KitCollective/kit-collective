#!/usr/bin/env node
// Runs the ratchet hooks listed in ratchets.json for Claude Code (PreToolUse on every shell tool).
// An entry without `.sh` is a hook module, <entry>.mjs beside this file: it exports
// judge(payload, { root, env }), which answers null to allow or the reason it denies, at once or
// as a promise. The modules run in this process (harness-v2/63), in one worker thread, so that this
// thread keeps time even when a hook never returns. An entry ending in `.sh` is a script, started
// with Git bash; it prints {"permission":"allow"|"deny"} and a deny exits 2.
// A deny blocks the command and its message goes to stderr, which Claude Code shows to the agent.
// A hook that crashes, cannot start or load, answers nothing or no verdict, or does not answer
// within the runner's limit is treated as a deny.
// A command from another shell than Bash is checked twice: as written, and rewritten to the Bash
// spellings the hooks match (shell-command.mjs). Either reading can deny it.
// Every hook runs for every reading, all at the same time; the reason shown is that of the first
// deny in list order (readings first, then the list), whichever answered first.
// Anything this runner cannot do is a deny: any other exit code would let the command run.
// Each hook's verdict on each reading is also written to the Hook log (lib/hook-log.mjs) before
// the runner answers: allow, deny (a reason, or a script's deny verdict whatever its exit code) or
// no-verdict (a timeout, a spawn or load error, no readable verdict, or a script's allow with a
// non-zero exit). The log changes no answer: it is loaded apart from the other modules and every
// error in it is ignored.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

// Claude Code lets a command hook run 600 s by default and lets the tool run when it times out
// (https://code.claude.com/docs/en/hooks, read 2026-12-09): the runner must answer well before.
// 20 s was too short for a Windows machine running the hook tests: ordinary commands were denied.
// KC_RATCHET_TIMEOUT_MS can only lower it.
const LIMIT_MS = 60_000;

/**
 * What one hook said on one reading. `reason` is null when it allows, else the reason it denies;
 * `verdict` and `said` (what the Hook log holds as its reason) say which kind of stop it was, and
 * `ms` how long it took.
 */
function outcome(started, reason, verdict = "no-verdict", said = reason) {
  return { reason, verdict, said, ms: Math.round(performance.now() - started) };
}

/** The worker thread: judges each job ({ id, url, entry, reading }) and posts its outcome. */
async function judgeModules({ jobs, root }) {
  const context = { root, env: process.env };
  await Promise.all(
    jobs.map(async ({ id, url, entry, reading }) => {
      const started = performance.now();
      let answered;
      try {
        const answer = await (await import(url)).judge(reading, context);
        if (answer === null) {
          answered = outcome(started, null, "allow", "");
        } else if (typeof answer === "string" && answer !== "") {
          answered = outcome(started, answer, "deny");
        } else {
          answered = outcome(started, `Ratchet hook gave no verdict: ${entry}`);
        }
      } catch (error) {
        answered = outcome(started, `Ratchet hook failed: ${entry}: ${error?.message}`);
      }
      parentPort.postMessage({ id, ...answered });
    }),
  );
}

// A judge that can never answer leaves the thread nothing to wait for: it ends, and its job is a
// deny without waiting for the limit.
if (isMainThread) {
  await main();
} else {
  judgeModules(workerData);
}

function deny(reason) {
  process.stderr.write(`${reason}\n`);
  process.exit(2);
}

/** One script on one reading: its outcome. */
function judgeScript({ bash, script, path, reading, root, limit }) {
  return new Promise((resolve) => {
    let stdout = "";
    let done = false;
    const finish = (...answer) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        resolve(outcome(started, ...answer));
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

/**
 * The module jobs ({ entry, reading }), judged in one worker thread: the outcome of each, in order.
 * A job without an answer when the thread ends, or when the limit passes, is a deny.
 */
function judgeInThread({ here, root, jobs, limit }) {
  if (jobs.length === 0) {
    return Promise.resolve([]);
  }
  const started = performance.now();
  const answers = jobs.map(() => undefined);
  const worker = new Worker(fileURLToPath(import.meta.url), {
    workerData: {
      root,
      jobs: jobs.map(({ entry, reading }, id) => ({
        id,
        entry,
        reading,
        url: pathToFileURL(join(here, `${entry}.mjs`)).href,
      })),
    },
  });
  return new Promise((resolve) => {
    let done = false;
    const finish = (unanswered) => {
      if (!done) {
        done = true;
        clearTimeout(timer);
        worker.terminate();
        resolve(
          answers.map((answer, id) =>
            answer === undefined ? outcome(started, unanswered(jobs[id])) : answer,
          ),
        );
      }
    };
    const timer = setTimeout(
      () => finish(({ entry }) => `Ratchet hook did not answer within ${limit / 1000} s: ${entry}`),
      limit,
    );
    let left = jobs.length;
    worker.on("message", ({ id, ...answer }) => {
      if (answers[id] === undefined) {
        answers[id] = answer;
        left -= 1;
        if (left === 0) {
          finish(() => null);
        }
      }
    });
    const ended = () => finish(({ entry }) => `Ratchet hook gave no verdict: ${entry}`);
    worker.on("error", ended);
    worker.on("exit", ended);
  });
}

async function main() {
  process.on("uncaughtException", (error) => deny(`Ratchet runner failed: ${error.message}`));
  process.on("unhandledRejection", (error) => deny(`Ratchet runner failed: ${error?.message}`));
  const hookLog = await import("./lib/hook-log.mjs").catch(() => null);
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

    /** @type {{ ratchets: string[] }} */
    const { ratchets } = JSON.parse(readFileSync(join(here, "ratchets.json"), "utf8"));
    if (!Array.isArray(ratchets) || ratchets.length === 0) {
      deny("Ratchet runner found an empty hook list in .claude/hooks/ratchets.json.");
    }

    const isScript = (entry) => entry.endsWith(".sh");
    const bash =
      ratchets.some(isScript) &&
      resolveBash({
        platform: process.platform,
        env: process.env,
        exists: existsSync,
        gitExecPath: () =>
          spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim() ?? "",
      });
    if (bash === null) {
      deny("Ratchet runner found no Git bash. Set CLAUDE_CODE_GIT_BASH_PATH to its bash.exe.");
    }

    const lowered = Number(process.env.KC_RATCHET_TIMEOUT_MS);
    const limit = lowered > 0 ? Math.min(lowered, LIMIT_MS) : LIMIT_MS;
    const jobs = readings.flatMap((reading, index) =>
      ratchets.map((entry) => ({ entry, reading, label: index === 0 ? "once" : "twice" })),
    );
    const modules = jobs.filter(({ entry }) => !isScript(entry));
    const [scripted, judged] = await Promise.all([
      Promise.all(
        jobs
          .filter(({ entry }) => isScript(entry))
          .map(({ entry, reading }) =>
            judgeScript({ bash, script: entry, path: join(here, entry), reading, root, limit }),
          ),
      ),
      judgeInThread({ here, root, jobs: modules, limit }),
    ]);
    const outcomes = jobs.map(({ entry }) => (isScript(entry) ? scripted : judged).shift());
    try {
      const call = hookLog?.describe(payload);
      jobs.forEach(({ entry, label }, index) => {
        const { verdict, said, ms } = outcomes[index];
        hookLog?.record({
          ...call,
          event: "PreToolUse",
          hook: entry,
          reading: label,
          verdict,
          ms,
          reason: said,
        });
      });
    } catch {
      // a missing or broken Hook log changes no verdict
    }
    const found = outcomes.find((one) => one.reason !== null);
    if (found !== undefined) {
      deny(found.reason);
    }
  } catch (error) {
    deny(`Ratchet runner failed: ${error.message}`);
  }
}
