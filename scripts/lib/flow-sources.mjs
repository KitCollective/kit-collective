/**
 * Session logs for the flow baseline (harness-v2/24). Reads only the log folders of this repository
 * and reduces each session to numbers, ticket ids and flags. Log text is used inside this module to
 * classify a record and is never returned.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

/** The folder name Claude Code gives the logs of sessions started in `path`. */
export const folderName = (path) => path.replace(/[^A-Za-z0-9]/g, "-");

/** Names T3 Code and Claude Code generate for a worktree: they end in a long hex id. */
const GENERATED_WORKTREE =
  /^(?:t3-[0-9a-f]{8}-[0-9a-f]{16}|(?:claude|codex)-[A-Za-z0-9-]*-[0-9a-f]{16})$/;

/**
 * The log folders of this repository, chosen by name. A folder that is not one of these is never
 * opened: the main checkout, its worktrees, and a sibling clone named `<repository>-private`.
 * The encoded names lose the path separators, so a prefix alone would also match another project
 * whose name starts with this one; a T3 worktree folder must therefore carry a generated name.
 * @param {{ projectsRoot: string, mainCheckout: string, worktrees: string[], home: string }} where
 */
export function ownLogFolders({ projectsRoot, mainCheckout, worktrees, home }) {
  if (!existsSync(projectsRoot)) {
    return [];
  }
  const repository = basename(mainCheckout);
  const clones = [mainCheckout, `${mainCheckout}-private`];
  const exact = new Set([...clones, ...worktrees].map(folderName));
  const claudeRoots = clones.map((path) => `${folderName(join(path, ".claude", "worktrees"))}-`);
  const t3Roots = [repository, `${repository}-private`].map(
    (name) => `${folderName(join(home, ".t3", "worktrees", name))}-`,
  );
  const own = (name) =>
    exact.has(name) ||
    claudeRoots.some((root) => name.startsWith(root)) ||
    t3Roots.some(
      (root) => name.startsWith(root) && GENERATED_WORKTREE.test(name.slice(root.length)),
    );
  return readdirSync(projectsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && own(entry.name))
    .map((entry) => join(projectsRoot, entry.name))
    .sort();
}

/** Openings of prompts that an application writes into a session, not a person. */
export const MACHINE_OPENINGS = [
  "[T3 Code",
  "Update on pull request",
  "Delegated task ",
  "<task-notification",
  "<command-",
  "<local-command",
  "<system-reminder",
  "<bash-",
  "This session is being continued",
  "[Request interrupted",
  "[Image:",
];

/** A notice that names a pull request first, so only its whole shape tells it from a typed message. */
const WATCH_ENDED = /^Pull request #\d+ \(https:\/\/\S+\) .*T3 Code stopped watching it\.$/s;

const EDIT_TOOLS = new Set(["Edit", "Write", "NotebookEdit"]);

/** A title that starts a review, possibly after a `reference:`. A title about review does not. */
const REVIEW_TITLE = /^\s*(?:[\w./-]+:\s*)?(?:re-?)?review\b/i;

const collapse = (text) =>
  String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();

const blocks = (record) => (Array.isArray(record.message?.content) ? record.message.content : []);

function textOf(record) {
  const content = record.message?.content;
  if (typeof content === "string") {
    return content;
  }
  return blocks(record)
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");
}

const isToolResult = (record) => blocks(record).some((block) => block.type === "tool_result");

function typedByPerson(record) {
  if (record.isMeta || record.isCompactSummary || record.promptSource === "system") {
    return false;
  }
  if (record.turnOrigin === "task_notification" || record.origin?.kind === "task-notification") {
    return false;
  }
  const text = textOf(record).trim();
  return !MACHINE_OPENINGS.some((opening) => text.startsWith(opening)) && !WATCH_ENDED.test(text);
}

/** @returns {{ records: any[], unreadable: number }} a line that does not parse is only counted */
function readRecords(path) {
  const records = [];
  let unreadable = 0;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim()) {
      continue;
    }
    try {
      records.push(JSON.parse(line));
    } catch {
      unreadable += 1;
    }
  }
  return { records, unreadable };
}

function filesUnder(directory) {
  if (!existsSync(directory)) {
    return [];
  }
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return filesUnder(path);
    }
    return entry.name.endsWith(".jsonl") ? [path] : [];
  });
}

function addUsage(messages, record) {
  const usage = record.message?.usage;
  if (record.type !== "assistant" || !record.message?.id || !usage) {
    return;
  }
  messages.set(record.message.id, {
    input: usage.input_tokens ?? 0,
    cacheWrite: usage.cache_creation_input_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  });
}

function readSession(path, refs) {
  const session = {
    messages: new Map(),
    titleTickets: [],
    openingTickets: [],
    branchTickets: new Set(),
    linkTickets: new Set(),
    reviewLike: false,
    edited: false,
    parent: null,
    delegations: [],
    asks: [],
    replies: [],
    first: null,
    last: null,
    unreadable: 0,
    // Text, kept only until delegated sessions are matched.
    opening: null,
    title: "",
  };
  const failed = new Set();
  let lastStop = null;
  const main = readRecords(path);
  session.unreadable += main.unreadable;

  for (const record of main.records) {
    if (record.timestamp) {
      session.first ??= record.timestamp;
      session.last = record.timestamp;
    }
    if (record.gitBranch) {
      for (const ticket of refs.branch(record.gitBranch)) {
        session.branchTickets.add(ticket);
      }
    }
    if (record.type === "custom-title") {
      session.title = String(record.customTitle ?? "");
    }
    if (record.type === "pr-link") {
      const ticket = refs.pullRequest(record.prRepository, record.prNumber);
      if (ticket) {
        session.linkTickets.add(ticket);
      }
    }
    addUsage(session.messages, record);
    if (record.type === "assistant") {
      for (const block of blocks(record)) {
        if (block.type !== "tool_use") {
          continue;
        }
        session.edited ||= EDIT_TOOLS.has(block.name);
        if (block.name.endsWith("__delegate_task")) {
          session.delegations.push({
            useId: block.id,
            key: block.input?.clientRequestId ?? block.id,
            input: block.input ?? {},
            at: record.timestamp,
          });
        }
        const question = block.name === "AskUserQuestion";
        if (question || block.name.endsWith("__request_secret")) {
          session.asks.push({
            id: block.id,
            kind: question ? "question" : "secret",
            tickets: refs.text(JSON.stringify(block.input ?? {})),
          });
        }
      }
      if (!record.isSidechain) {
        lastStop = record.message?.stop_reason ?? lastStop;
      }
    }
    if (record.type === "user" && !record.isSidechain) {
      if (isToolResult(record)) {
        for (const block of blocks(record)) {
          if (block.type === "tool_result" && block.is_error) {
            failed.add(block.tool_use_id);
          }
        }
        continue;
      }
      if (session.opening === null && !record.isMeta && !record.isCompactSummary) {
        session.opening = collapse(textOf(record));
        session.openingTickets = refs.text(textOf(record));
      } else if (lastStop === "end_turn" && typedByPerson(record)) {
        session.replies.push(record.uuid);
      }
      lastStop = null;
    }
  }

  for (const file of filesUnder(join(path.slice(0, -".jsonl".length), "subagents"))) {
    const sub = readRecords(file);
    session.unreadable += sub.unreadable;
    for (const record of sub.records) {
      addUsage(session.messages, record);
      session.edited ||=
        record.type === "assistant" &&
        blocks(record).some((block) => block.type === "tool_use" && EDIT_TOOLS.has(block.name));
    }
  }

  session.delegations = session.delegations.filter((d) => !failed.has(d.useId));
  session.titleTickets = refs.text(session.title);
  session.reviewLike = REVIEW_TITLE.test(session.title);
  return session;
}

/** How much of a delegated brief must appear in a session's first prompt to call it that task. */
const BRIEF = { compared: 200, shortest: 20 };

/** Links each delegated task to the session it started, then drops all text. */
function matchDelegations(sessions, refs) {
  const tasks = sessions
    .flatMap((owner) => owner.delegations.map((task) => ({ owner, task })))
    .sort((a, b) => String(a.task.at).localeCompare(String(b.task.at)));
  const seen = new Map();
  for (const { owner, task } of tasks) {
    const { input } = task;
    const title = String(input.title ?? "");
    const titled = refs.text(title);
    task.tickets = titled.length > 0 ? titled : refs.text(String(input.task ?? "").slice(0, 600));
    task.role = String(input.role ?? (/\breview\b/i.test(title) ? "review" : "")).toLowerCase();
    // A repeated call with the same request id is the same task.
    if (seen.has(task.key)) {
      task.repeat = true;
      continue;
    }
    seen.set(task.key, task);
    const brief = collapse(input.task).slice(0, BRIEF.compared);
    if (brief.length < BRIEF.shortest) {
      continue;
    }
    const fits = sessions.filter((s) => s !== owner && !s.parent && s.opening?.includes(brief));
    const child = fits.find((s) => s.title === title) ?? fits[0];
    if (child) {
      child.parent = { role: task.role, tickets: task.tickets };
      task.hasLog = true;
    }
  }
  for (const session of sessions) {
    session.delegations = session.delegations
      .filter((task) => !task.repeat)
      .map(({ key, role, tickets, at, hasLog }) => ({ key, role, tickets, at, hasLog: !!hasLog }));
    delete session.opening;
    delete session.title;
  }
}

/**
 * @param {string[]} folders log folders: each holds `<session>.jsonl` and `<session>/subagents/`
 * @param {{ text: (s: string) => string[], branch: (b: string) => string[],
 *   pullRequest: (repo: string, number: number) => string | undefined }} refs
 */
export function readSessions(folders, refs) {
  const sessions = folders.flatMap((folder) =>
    readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
      .map((entry) => readSession(join(folder, entry.name), refs)),
  );
  sessions.sort((a, b) => String(a.first).localeCompare(String(b.first)));
  matchDelegations(sessions, refs);
  return sessions;
}
