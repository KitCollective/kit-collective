#!/usr/bin/env node
// A second agent judges what is about to be published (repo-boundary/03). The text that would
// leave, and nothing else, goes to a model together with docs/agents/publish-policy.md; the model
// answers allow or stop. A judge that cannot run, is too slow or answers unclearly stops the
// publication too. It lowers the risk; it does not remove it: docs/agents/publish-gate.md lists
// what it does not see.
//
// - No argument: Claude Code PreToolUse. Shell tools (a `gh` write) and the T3 tools that write a
//   pull request, issue or comment. Exit 2 denies.
// - `pre-push <remote> <url>` (from .githooks/pre-push, git's ref lines on stdin): exit 1 stops it.
// - `allow [<id>]`: Nicklas's way past a stop, from his own terminal, as `guard-files.mjs allow`.
//
// The model call is the one replaceable thing (`call`), and only in-process: no environment
// variable replaces it, because one set in a shell command would reach the pre-push hook.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isGitHubRepo, loadList, outgoingRevisions } from "./private-paths.mjs";
import { normalizeShellCommand, SHELL_TOOLS } from "./shell-command.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const SELF = fileURLToPath(import.meta.url);

export function loadConfig() {
  return JSON.parse(readFileSync(join(HERE, "publish-gate.json"), "utf8"));
}

// ------------------------------------------------------------------------- the judge

/** What the judge is given: the policy as it is and the outgoing text as it is. */
export const judgeInput = (policy, text) => ({ system: policy, user: text });

/** Exactly one JSON object with a `verdict` of `allow` or `stop`, alone or in a code fence. */
export function parseVerdict(reply) {
  const unclear = { verdict: "unclear" };
  const text = String(reply ?? "")
    .trim()
    .replace(/^```(?:json)?\s*\n([\s\S]*)\n```$/, "$1")
    .trim();
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return unclear;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return unclear;
  }
  if (value.verdict === "allow") {
    return { verdict: "allow" };
  }
  if (value.verdict === "stop") {
    const word = (field) => (typeof field === "string" && field.trim() ? field.trim() : undefined);
    return { verdict: "stop", reason: word(value.reason), change: word(value.change) };
  }
  return unclear;
}

/** Pieces of at most `size` characters that join back to `text`, cut at line ends where they can. */
export function chunkText(text, size) {
  const pieces = [];
  let piece = "";
  for (const line of text.split(/(?<=\n)/)) {
    if (piece && piece.length + line.length > size) {
      pieces.push(piece);
      piece = "";
    }
    if (line.length > size) {
      for (let at = 0; at < line.length; at += size) {
        pieces.push(line.slice(at, at + size));
      }
    } else {
      piece += line;
    }
  }
  if (piece) {
    pieces.push(piece);
  }
  return pieces;
}

const within = (promise, seconds, what) => {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${what} gave no answer in ${seconds} s`)),
      seconds * 1000,
    );
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

const cannotRun = (reason, usage) => ({
  verdict: "stop",
  kind: "could-not-run",
  reason: `The judge could not run (${reason}), so nothing was published.`,
  change: "Run it again in a moment, or ask Nicklas to allow it.",
  usage,
});

/** One piece of text to the models in order; a model that could not run hands over to the next. */
async function judgePiece(piece, { policy, call, config }, deadline, usage) {
  const failures = [];
  for (const model of config.models) {
    const left = (deadline - Date.now()) / 1000;
    if (left <= 0) {
      failures.push("out of time");
      break;
    }
    let answer;
    try {
      answer = await within(
        call(model, judgeInput(policy, piece)),
        Math.min(config.callSeconds, left),
        model,
      );
    } catch (error) {
      failures.push(`${model}: ${error.message}`);
      continue;
    }
    usage.input += answer?.usage?.input ?? 0;
    usage.output += answer?.usage?.output ?? 0;
    const verdict = parseVerdict(answer?.text);
    if (verdict.verdict === "unclear") {
      return {
        verdict: "stop",
        kind: "unclear",
        reason: `The judge's answer was unclear (${model}), so nothing was published.`,
        change: "Run it again, or ask Nicklas to allow it.",
      };
    }
    return verdict.verdict === "stop" ? { ...verdict, kind: "found" } : verdict;
  }
  return cannotRun(failures.join("; "));
}

/**
 * Allow or stop `text`. Never throws: whatever goes wrong is a stop.
 * @returns {Promise<{ verdict: "allow" | "stop", kind?: string, reason?: string, change?: string,
 *   usage: { input: number, output: number } }>}
 */
export async function judgeText(text, { policy, call, config }) {
  const usage = { input: 0, output: 0 };
  try {
    const pieces = chunkText(text, config.chunkChars);
    if (pieces.length > config.maxChunks) {
      return {
        verdict: "stop",
        kind: "too-large",
        reason: `The text is too large to judge (${text.length} characters), so nothing was published.`,
        change: "Publish it in smaller parts, or ask Nicklas to allow it.",
        usage,
      };
    }
    const deadline = Date.now() + config.totalSeconds * 1000;
    for (const piece of pieces) {
      const result = await judgePiece(piece, { policy, call, config }, deadline, usage);
      if (result.verdict !== "allow") {
        return { ...result, usage };
      }
    }
    return { verdict: "allow", usage };
  } catch (error) {
    return { ...cannotRun(error.message, usage), usage };
  }
}

const PI_KEY_ARGS = ["auth", "print-api-key", "--provider", "openrouter"];

/**
 * How to start `pi` for the key. On Windows pi is pi.cmd, which only a shell starts, so it gets one
 * fixed command line built from constants and nothing else; everywhere else pi runs as a program.
 */
export function piKeyCommand(platform) {
  const options = { encoding: "utf8", timeout: 30_000 };
  if (platform === "win32") {
    return {
      command: ["pi", ...PI_KEY_ARGS].join(" "),
      args: [],
      options: { ...options, shell: true },
    };
  }
  return { command: "pi", args: PI_KEY_ARGS, options };
}

/** The real model call: OpenRouter, from the key in the environment or the one Pi holds. */
export async function openRouterCall(model, { system, user }, config = loadConfig()) {
  let key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    const { command, args, options } = piKeyCommand(process.platform);
    const found = spawnSync(command, args, options);
    key = found.status === 0 ? found.stdout.trim() : "";
  }
  if (!key) {
    throw new Error("no OpenRouter key: set OPENROUTER_API_KEY or log in with pi");
  }
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(config.callSeconds * 1000),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      max_tokens: config.maxTokens,
      temperature: 0,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      // No provider that trains on or logs prompts: the text is not published yet.
      provider: { data_collection: "deny" },
      // GLM 5.3 Flash refuses to run without reasoning (HTTP 400 on enabled:false), so each model
      // has its own setting in the config; a reasoning model's thinking also counts in maxTokens.
      reasoning: config.reasoning?.[model] ?? { effort: "low" },
    }),
  });
  if (!response.ok) {
    throw new Error(`${model}: HTTP ${response.status}`);
  }
  const json = await response.json();
  return {
    text: json.choices?.[0]?.message?.content ?? "",
    usage: { input: json.usage?.prompt_tokens ?? 0, output: json.usage?.completion_tokens ?? 0 },
  };
}

// ------------------------------------------------------------------------- the stop, and the allow

/** A short id for exactly this text: allowing it allows nothing else. */
export const textId = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);

export function stopMessage({ route, result, id }) {
  return (
    `BLOCKED: the publish gate stopped this ${route}.\n` +
    `${result.reason ?? "The judge found material the policy keeps private."}\n` +
    `What to change: ${result.change ?? "take out what the policy keeps private."}\n` +
    "Private material is written with node scripts/private-home.mjs (docs/agents/private-home.md).\n" +
    "Only Nicklas can publish this text as it stands. In his own terminal he reads it with\n" +
    `  $ node "${SELF}" allow\n` +
    "and allows exactly this text with\n" +
    `  $ node "${SELF}" allow ${id}\n` +
    `Nothing was ${route === "git push" ? "pushed" : "published"}.`
  );
}

/**
 * Judge `text` for a route, unless Nicklas allowed exactly it. A stop keeps the text under
 * `stateDir` so that he can read it before he allows it.
 */
export async function gateText({ route, text, policy, call, config, stateDir }) {
  if (!text.trim()) {
    return { ok: true };
  }
  const id = textId(text);
  if (existsSync(join(stateDir, "allowed", id))) {
    return { ok: true, id };
  }
  const result = await judgeText(text, { policy, call, config });
  if (result.verdict === "allow") {
    return { ok: true, id, usage: result.usage };
  }
  mkdirSync(join(stateDir, "stopped"), { recursive: true });
  writeFileSync(
    join(stateDir, "stopped", `${id}.json`),
    JSON.stringify({ route, reason: result.reason, text, at: new Date().toISOString() }),
  );
  return { ok: false, id, message: stopMessage({ route, result, id }), usage: result.usage };
}

/** `allow` lists what was stopped; `allow <id>` lets exactly that text through. Nicklas only. */
export function allowCommand(args, { stateDir, env }) {
  const [id] = args;
  const stopped = existsSync(join(stateDir, "stopped"))
    ? readdirSync(join(stateDir, "stopped")).map((name) => name.replace(/\.json$/, ""))
    : [];
  if (!id) {
    if (stopped.length === 0) {
      return { exit: 0, stdout: "Nothing is waiting for an allow.\n", stderr: "" };
    }
    const shown = stopped.map((name) => {
      const record = JSON.parse(readFileSync(join(stateDir, "stopped", `${name}.json`), "utf8"));
      return `--- ${name}  (${record.route}, ${record.at})\n${record.reason}\n\n${record.text}\n`;
    });
    return {
      exit: 0,
      stdout: `${shown.join("\n")}\nTo allow exactly one of these texts, run: node "${SELF}" allow <id>\n`,
      stderr: "",
    };
  }
  if (env.CLAUDECODE) {
    return {
      exit: 1,
      stdout: "",
      stderr: "Refused: run this in your own terminal, not from a Claude Code session.\n",
    };
  }
  if (!/^[0-9a-f]{12}$/.test(id) || !stopped.includes(id)) {
    return {
      exit: 1,
      stdout: "",
      stderr: `Refused: no stopped text has the id ${id}. Run allow without an id to list them.\n`,
    };
  }
  mkdirSync(join(stateDir, "allowed"), { recursive: true });
  writeFileSync(join(stateDir, "allowed", id), `${new Date().toISOString()}\n`);
  return {
    exit: 0,
    stdout: `Allowed the text ${id}. The same text now goes through.\n`,
    stderr: "",
  };
}

// ------------------------------------------------------------------------- the routes

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const GH = "(?:^|[^\\w-])gh(?:\\.(?:exe|cmd|bat|com|ps1))?\\s+";
const GH_WRITE = new RegExp(
  `${GH}(?:(?:pr|issue)\\s+(?:create|edit|comment|review|merge)\\b|release\\s+(?:create|edit)\\b|(?:pr|issue)\\s+(?:close|reopen)\\b[^;&|\\n]*\\s(?:--comment|-c)\\b)`,
  "gi",
);
const GH_API = new RegExp(`${GH}api\\b([^;&|\\n]*)`, "gi");

/** The command with quotes, backticks, backslashes and carets taken out, as block-pr-lane reads it. */
const squash = (text) => text.replace(/\r?\n/g, " ").replace(/[\\"'`^]/g, "");

/** Each way of reading a command that can show a `gh` write; a rewrite can only add a hit. */
const readings = (command) => [
  command,
  normalizeShellCommand(command),
  squash(command),
  squash(normalizeShellCommand(command)),
];

function writesOf(command) {
  let most = 0;
  for (const reading of readings(command)) {
    let count = [...reading.matchAll(GH_WRITE)].length;
    for (const [, rest] of reading.matchAll(GH_API)) {
      // A short flag may carry its value attached (`-XPOST`, `-Fbody=@file`), as gh reads it.
      const method = /(?:^|\s)(?:-X\s*|--method(?:=|\s+))(\w+)/i.exec(rest)?.[1];
      const fields = /(?:^|\s)(?:-[fF]\S|(?:-[fF]|--field|--raw-field|--input)(?:=|\s))/.test(rest);
      count += (method ? method.toUpperCase() !== "GET" : fields) ? 1 : 0;
    }
    most = Math.max(most, count);
  }
  return most;
}

/** The files a `gh` write takes its text from. Stdin and unreadable files are `error`. */
function filesOf(command) {
  const isApi = readings(command).some((reading) => new RegExp(`${GH}api\\b`, "i").test(reading));
  const value = "(?:\"([^\"]+)\"|'([^']+)'|(\\S+))";
  const pattern = isApi
    ? new RegExp(
        `(?:--input(?:=|\\s+)|(?:\\s-[fF]\\s*|\\s--(?:raw-)?field(?:=|\\s+))[^\\s=@]+=@)${value}`,
        "g",
      )
    : new RegExp(`(?:--body-file(?:=|\\s+)|\\s-F(?:=|\\s*))${value}`, "g");
  return [...command.matchAll(pattern)].map((match) =>
    match.slice(1).find((part) => part !== undefined),
  );
}

/**
 * The text a shell command would publish, or null when it publishes nothing: the command as
 * written and the files it takes its text from. `error` when a file cannot be read, because then
 * the text cannot be judged.
 */
export function outgoingFromShell(
  command,
  { cwd, readFile = (path) => readFileSync(path, "utf8") },
) {
  if (writesOf(command) === 0) {
    return null;
  }
  let text = command;
  for (const file of filesOf(command)) {
    if (file === "-") {
      return {
        error: "the text comes from standard input, so it cannot be read before it is published",
      };
    }
    try {
      text += `\n${readFile(isAbsolute(file) ? file : resolve(cwd ?? ".", file))}`;
    } catch (error) {
      return { error: `the text file ${file} cannot be read (${error.code ?? error.message})` };
    }
  }
  return { text };
}

const T3_PREFIX = "mcp__t3-code__";
const T3_WRITES = new Set([
  "pull_request_create",
  "pull_request_update",
  "pull_request_respond",
  "pull_request_review",
  "create_issue",
  "comment_on_issue",
]);

/** The text of a T3 tool call that writes a pull request, issue or comment; null for any other tool. */
export function outgoingFromTool(toolName, input) {
  if (!toolName.startsWith(T3_PREFIX) || !T3_WRITES.has(toolName.slice(T3_PREFIX.length))) {
    return null;
  }
  const parts = [
    input?.title,
    input?.body,
    ...(input?.comments ?? []).map((comment) => comment?.body),
  ];
  return parts.filter((part) => typeof part === "string" && part.trim()).join("\n\n");
}

const namesRepo = (text, repo) =>
  new RegExp(`(?:^|[/:\\s=])${escaped(repo)}(?:\\.git)?/?(?=\\s|$)`, "i").test(text);

/** Whether a `gh` write names, or runs in a checkout of, a repository that is private. */
function privateShellTarget(command, cwd, privateRepos) {
  if (writesOf(command) !== 1) {
    return false;
  }
  const named = /(?:--repo|-R)(?:=|\s+)(\S+)/.exec(squash(command))?.[1];
  if (named) {
    return privateRepos.some((repo) => namesRepo(named, repo));
  }
  const origin = spawnSync("git", ["remote", "get-url", "origin"], { cwd, encoding: "utf8" });
  return (
    origin.status === 0 && privateRepos.some((repo) => isGitHubRepo(origin.stdout.trim(), repo))
  );
}

function loadPolicy({ policy, policyPath }) {
  if (policy !== undefined) {
    return policy;
  }
  try {
    return readFileSync(policyPath, "utf8");
  } catch (error) {
    throw new Error(`the publish policy cannot be read (${policyPath}): ${error.message}`);
  }
}

/** PreToolUse: the payload in, `{ exit, stderr }` out. Whatever fails is a deny. */
export async function onHook(payload, deps) {
  try {
    const toolName = payload.tool_name ?? "";
    const input = payload.tool_input ?? {};
    const privateRepos = loadList().privateRepos;
    let route;
    let text;
    if (SHELL_TOOLS.includes(toolName)) {
      const found = outgoingFromShell(String(input.command ?? ""), { cwd: payload.cwd });
      if (!found) {
        return { exit: 0, stderr: "" };
      }
      route = "gh write";
      if (found.error) {
        return {
          exit: 2,
          stderr: `BLOCKED: the publish gate cannot judge this ${route}: ${found.error}. Put the text in the command or in a file.\n`,
        };
      }
      if (privateShellTarget(String(input.command), payload.cwd, privateRepos)) {
        return { exit: 0, stderr: "" };
      }
      text = found.text;
    } else {
      text = outgoingFromTool(toolName, input);
      if (text === null) {
        return { exit: 0, stderr: "" };
      }
      route = toolName.slice(T3_PREFIX.length);
      if (
        typeof input.repository === "string" &&
        privateRepos.some((repo) => namesRepo(input.repository, repo))
      ) {
        return { exit: 0, stderr: "" };
      }
    }
    const verdict = await gateText({ ...deps, route, text, policy: loadPolicy(deps) });
    return verdict.ok ? { exit: 0, stderr: "" } : { exit: 2, stderr: `${verdict.message}\n` };
  } catch (error) {
    return {
      exit: 2,
      stderr: `BLOCKED: the publish gate cannot run: ${error.message}\nNothing was published.\n`,
    };
  }
}

/** The text of a push: the ref names, then each commit the remote lacks with its added lines. */
function pushText(revisions, refs, run) {
  // The commits come first, and each commit's message and diff in a call of their own: nothing a
  // message or a file holds can then act as the border between the two.
  const shas = run(["rev-list", "--stdin"], {
    input: revisions.map((revision) => `${revision}\n`).join(""),
  })
    .split("\n")
    .filter(Boolean);
  const commits = shas.map((sha) => {
    const message = run(["log", "-1", "--no-show-signature", "--format=%B", sha]);
    const diff = run([
      "log",
      "-1",
      "--no-show-signature",
      "--no-renames",
      "--no-ext-diff",
      "--no-textconv",
      "--diff-merges=combined",
      "-p",
      "-U0",
      "--format=",
      sha,
    ]);
    const added = diff.split("\n").filter((line) => /^(\+|diff --git |Binary files )/.test(line));
    return `${message.trim()}\n${added.join("\n")}`;
  });
  return `${refs.join("\n")}\n\n${commits.join("\n\n")}`;
}

/** pre-push: git's ref lines in `stdin`, the remote's `url`, the checkout `cwd`. Exit 1 stops the push. */
export async function onPrePush({ url, stdin, cwd }, deps) {
  try {
    const list = loadList();
    const lines = stdin
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split(" "));
    const live = lines.filter(([, sha]) => !/^0+$/.test(sha));
    if (live.length === 0 || list.privateRepos.some((repo) => isGitHubRepo(url, repo))) {
      return { exit: 0, stderr: "" };
    }
    const { revisions, run } = outgoingRevisions(
      list,
      url,
      live.map(([, sha]) => sha),
      cwd,
    );
    const text = pushText(
      revisions,
      live.map(([, , ref]) => ref),
      run,
    );
    const verdict = await gateText({ ...deps, route: "git push", text, policy: loadPolicy(deps) });
    return verdict.ok ? { exit: 0, stderr: "" } : { exit: 1, stderr: `${verdict.message}\n` };
  } catch (error) {
    return {
      exit: 1,
      stderr: `pre-push: the publish gate cannot run: ${error.message}\nNothing was pushed.\n`,
    };
  }
}

// ------------------------------------------------------------------------- the command line

/** Where a checkout keeps what was stopped and allowed: inside its git directory, never pushed. */
function stateDirOf(cwd) {
  const found = spawnSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
    cwd,
    encoding: "utf8",
  });
  if (found.status !== 0) {
    throw new Error("not inside a git checkout");
  }
  return join(found.stdout.trim(), "kc-publish-gate");
}

function realDeps(cwd) {
  const config = loadConfig();
  return {
    policyPath: join(ROOT, config.policy),
    call: (model, input) => openRouterCall(model, input, config),
    config,
    stateDir: stateDirOf(cwd),
  };
}

async function main() {
  const [mode, ...args] = process.argv.slice(2);
  let result;
  try {
    if (mode === "allow") {
      result = allowCommand(args, { stateDir: stateDirOf(process.cwd()), env: process.env });
      process.stdout.write(result.stdout);
    } else if (mode === "pre-push") {
      result = await onPrePush(
        { url: args[1], stdin: readFileSync(0, "utf8"), cwd: process.cwd() },
        realDeps(process.cwd()),
      );
    } else {
      const payload = JSON.parse(readFileSync(0, "utf8"));
      result = await onHook(payload, realDeps(payload.cwd ?? process.cwd()));
    }
  } catch (error) {
    result = {
      exit: mode === "allow" || mode === "pre-push" ? 1 : 2,
      stderr: `The publish gate cannot run: ${error.message}\nNothing was published.\n`,
    };
  }
  process.stderr.write(result.stderr);
  process.exitCode = result.exit;
}

if (process.argv[1] && realpathSync(process.argv[1]) === SELF) {
  await main();
}
