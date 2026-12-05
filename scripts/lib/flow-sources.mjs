/**
 * Session logs for the flow baseline (harness-v2/24). Reads only the log folders of this repository,
 * uses only sessions that ran in its checkouts, and reduces each session to numbers, ticket ids and
 * flags. Log text is used inside this module to classify a record and is never returned.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ownTicket } from "./flow-baseline.mjs";

/** The folder name Claude Code gives the logs of sessions started in `path`. */
export const folderName = (path) => path.replace(/[^A-Za-z0-9]/g, "-");

/**
 * Names T3 Code and Claude Code generate for a worktree: they end in a long hex id. The part between
 * may not hold a second generated opening: that is how the folder of another project, say
 * `<repository>-claude`, reads once the separators are gone.
 */
const GENERATED_WORKTREE =
  /^(?:t3-[0-9a-f]{8}-[0-9a-f]{16}|(?:claude|codex)-(?!(?:[a-z0-9-]*-)?(?:claude|codex)-)(?!(?:[a-z0-9-]*-)?t3-[0-9a-f]{8}-)[a-z0-9-]*-[0-9a-f]{16})$/i;

/** One spelling per directory: forward slashes, and one case for a Windows drive path. */
function samePath(path) {
  const slashed = String(path).replaceAll("\\", "/").replace(/\/+$/, "");
  return /^[A-Za-z]:/.test(slashed) ? slashed.toLowerCase() : slashed;
}

/**
 * The checkouts of this repository: the main checkout, a sibling clone named `<repository>-private`,
 * the worktrees git lists, and generated worktrees under T3 Code's folder for either clone.
 * @param {{ mainCheckout: string, worktrees: string[], home: string }} where
 */
export function ownCheckouts({ mainCheckout, worktrees, home }) {
  const repository = basename(mainCheckout);
  const clones = [mainCheckout, `${mainCheckout}-private`];
  const checkouts = [...clones, ...worktrees];
  const t3Roots = [repository, `${repository}-private`].map((name) =>
    join(home, ".t3", "worktrees", name),
  );
  const roots = checkouts.map(samePath);
  const generated = t3Roots.map((path) => `${samePath(path)}/`);

  const exactFolders = new Set(checkouts.map(folderName));
  const claudeFolders = clones.map((path) => `${folderName(join(path, ".claude", "worktrees"))}-`);
  const t3Folders = t3Roots.map((path) => `${folderName(path)}-`);
  const ownFolder = (name) =>
    exactFolders.has(name) ||
    claudeFolders.some((root) => name.startsWith(root)) ||
    t3Folders.some(
      (root) => name.startsWith(root) && GENERATED_WORKTREE.test(name.slice(root.length)),
    );

  return {
    /** Whether a working directory is one of these checkouts or lies inside one. */
    holds(directory) {
      const path = samePath(directory);
      if (path.split("/").includes("..")) {
        return false;
      }
      return (
        roots.some((root) => path === root || path.startsWith(`${root}/`)) ||
        generated.some(
          (root) =>
            path.startsWith(root) && GENERATED_WORKTREE.test(path.slice(root.length).split("/")[0]),
        )
      );
    },
    /**
     * The log folders chosen by name. A folder that is not one of these is never opened. Encoded
     * names lose the path separators, so each session's working directory is checked as well.
     */
    logFolders(projectsRoot) {
      if (!existsSync(projectsRoot)) {
        return [];
      }
      return readdirSync(projectsRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && ownFolder(entry.name))
        .map((entry) => join(projectsRoot, entry.name))
        .sort();
    },
  };
}

/** Openings of prompts that an application writes into a session, not a person. */
export const MACHINE_OPENINGS = [
  "[T3 Code",
  "Update on pull request",
  "Delegated task ",
  "<task-notification",
  "<local-command",
  "<system-reminder",
  "<bash-stdout",
  "<bash-stderr",
  "This session is being continued",
  "[Request interrupted",
  "[Image:",
];

/** A notice that names a pull request first, so only its whole shape tells it from a typed message. */
const WATCH_ENDED = /^Pull request #\d+ \(https:\/\/\S+\) .*T3 Code stopped watching it\.$/s;

const EDIT_TOOLS = new Set(["Edit", "Write", "NotebookEdit"]);

/** A title that starts a review, possibly after a `reference:`. A title about review does not. */
const REVIEW_TITLE = /^\s*(?:[\w./-]+:\s*)?(?:re-?)?review\b/i;
const FIX_TITLE = /\b(?:fix\w*|address\w*|apply\w*|resolv\w*)\b/i;
/** `<ticket>:` at the start of a title: the ticket the title is about, whatever else it names. */
const LEADING_TICKET = /^\s*([a-z][a-z0-9-]*\/\d{2}|[A-Z][A-Z0-9]*-\d+)\s*:/;

/** How a delegated task is tied to the session it started. */
export const CHILD = { shortestBrief: 20, minutes: 10 };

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

const directoriesIn = (records) =>
  records.map((record) => record.cwd).filter((cwd) => typeof cwd === "string");

const spoke = (records) => records.some((r) => r.type === "user" || r.type === "assistant");

/**
 * A session file that is not used. Only its unreadable lines are counted and its timestamps read:
 * `span` is when it ran, or `null` where an unreadable line or no timestamp leaves that unknown.
 */
function leftOut(why, files) {
  const unreadable = files.reduce((sum, file) => sum + file.unreadable, 0);
  const times = files
    .flatMap((file) => file.records.map((record) => Date.parse(record.timestamp)))
    .filter(Number.isFinite);
  const span =
    unreadable === 0 && times.length > 0 ? [Math.min(...times), Math.max(...times)] : null;
  return { leftOut: why, span, unreadable };
}

/**
 * A session file and its subagents, if every working directory they record is one of this
 * repository's checkouts. Without `holds` (folders given by hand) they are read as they are.
 * @returns {{ main: any, subagents: any[] } |
 *   { leftOut: "elsewhere" | "unconfirmed" | null, span?: number[] | null, unreadable?: number }}
 */
function readFiles(path, holds) {
  const main = readRecords(path);
  const directories = directoriesIn(main.records);
  if (holds && directories.length > 0 && !holds(directories[0])) {
    return { leftOut: "elsewhere" };
  }
  // Every line of the conversation torn: whose session it was cannot be read from it.
  if (main.unreadable > 0 && !spoke(main.records)) {
    return leftOut("unconfirmed", [main]);
  }
  if (holds && directories.length === 0) {
    return spoke(main.records) ? leftOut("unconfirmed", [main]) : { leftOut: null };
  }
  const subagents = filesUnder(join(path.slice(0, -".jsonl".length), "subagents")).map(readRecords);
  const all = [...directories, ...subagents.flatMap((sub) => directoriesIn(sub.records))];
  if (holds && !all.every(holds)) {
    return leftOut("unconfirmed", [main, ...subagents]);
  }
  return { main, subagents };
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

/** Whether an edit wrote a ticket or planning file: under `.scratch/`, or a clone's `tracker/`. */
function writesTickets(input, cwd) {
  const path = samePath(input?.file_path ?? input?.notebook_path ?? "");
  const base = cwd ? `${samePath(cwd)}/` : "";
  const local = base && path.startsWith(base) ? path.slice(base.length) : path;
  return /(?:^|\/)\.scratch\/|^tracker\/|-private\/tracker\//.test(local);
}

/** What the tool calls of one record say: changed files, delegated tasks and refused calls. */
function addCalls(session, record, failed) {
  for (const block of blocks(record)) {
    if (record.type === "user" && block.type === "tool_result" && block.is_error) {
      failed.add(block.tool_use_id);
    }
    if (record.type !== "assistant" || block.type !== "tool_use") {
      continue;
    }
    session.edited ||= EDIT_TOOLS.has(block.name) && !writesTickets(block.input, record.cwd);
    if (block.name.endsWith("__delegate_task")) {
      session.delegations.push({
        useId: block.id,
        requestId: block.input?.clientRequestId ?? block.id,
        input: block.input ?? {},
        at: record.timestamp,
      });
    }
  }
}

function addAsks(session, record, refs) {
  for (const block of blocks(record)) {
    const question = block.name === "AskUserQuestion";
    if (block.type === "tool_use" && (question || block.name.endsWith("__request_secret"))) {
      session.asks.push({
        id: block.id,
        kind: question ? "question" : "secret",
        tickets: refs.text(JSON.stringify(block.input ?? {})),
      });
    }
  }
}

function readSession(path, refs, holds) {
  const files = readFiles(path, holds);
  if (!files.main) {
    return files;
  }
  const session = {
    messages: new Map(),
    titleTickets: [],
    openingTickets: [],
    branchTickets: new Set(),
    linkTickets: new Set(),
    linkedOther: false,
    planned: new Set(),
    reviewLike: false,
    edited: false,
    parent: null,
    delegations: [],
    asks: [],
    replies: [],
    first: null,
    last: null,
    unreadable: files.main.unreadable,
    // Text, kept only until delegated sessions are matched.
    opening: null,
    title: "",
  };
  const failed = new Set();
  let lastStop = null;

  for (const record of files.main.records) {
    if (record.timestamp) {
      session.first ??= record.timestamp;
      session.last = record.timestamp;
    }
    if (record.gitBranch) {
      for (const ticket of refs.branch(record.gitBranch)) {
        session.branchTickets.add(ticket);
      }
      for (const ticket of refs.plannedOn(record.gitBranch)) {
        session.planned.add(ticket);
      }
    }
    if (record.type === "custom-title") {
      session.title = String(record.customTitle ?? "");
    }
    if (record.type === "pr-link") {
      const ticket = refs.pullRequest(record.prRepository, record.prNumber);
      if (ticket) {
        session.linkTickets.add(ticket);
      } else {
        session.linkedOther = true;
      }
      for (const planned of refs.planned(record.prRepository, record.prNumber)) {
        session.planned.add(planned);
      }
    }
    addUsage(session.messages, record);
    addCalls(session, record, failed);
    if (record.type === "assistant") {
      addAsks(session, record, refs);
      if (!record.isSidechain) {
        lastStop = record.message?.stop_reason ?? lastStop;
      }
    }
    if (record.type !== "user" || record.isSidechain || isToolResult(record)) {
      continue;
    }
    if (session.opening === null && !record.isMeta && !record.isCompactSummary) {
      session.opening = collapse(textOf(record));
      session.openingTickets = refs.text(textOf(record));
    } else if (lastStop === "end_turn" && typedByPerson(record)) {
      session.replies.push(record.uuid);
    }
    // A harness note is not a prompt: the run is still waiting after one.
    if (!record.isMeta) {
      lastStop = null;
    }
  }

  for (const sub of files.subagents) {
    session.unreadable += sub.unreadable;
    for (const record of sub.records) {
      addUsage(session.messages, record);
      addCalls(session, record, failed);
      if (record.type === "assistant") {
        addAsks(session, record, refs);
      }
    }
  }

  // A refused call asked for nothing; a request id used twice in one session is one task.
  const requested = new Set();
  session.delegations = session.delegations.filter((task) => {
    if (failed.has(task.useId) || requested.has(task.requestId)) {
      return false;
    }
    requested.add(task.requestId);
    return true;
  });
  session.titleTickets = refs.text(session.title);
  session.reviewLike = REVIEW_TITLE.test(session.title);
  return session;
}

/** The role of a task: as given, else read from its title; `unclear` when the title only hints. */
function roleOf(input) {
  const given = String(input.role ?? "")
    .trim()
    .toLowerCase();
  if (given) {
    return { role: given, unclear: false };
  }
  const title = String(input.title ?? "");
  const starts = REVIEW_TITLE.test(title);
  const fixes = FIX_TITLE.test(title);
  if (starts && !fixes) {
    return { role: "review", unclear: false };
  }
  return { role: "", unclear: /review/i.test(title) && (starts || !fixes) };
}

/** What a task's title settles by itself; `null` when it names no ticket. */
function ticketsOfTitle(input, refs) {
  const title = String(input.title ?? "");
  const titled = refs.text(title);
  if (titled.length < 2) {
    return titled.length === 1 ? { tickets: titled, maybe: [] } : null;
  }
  const leading = LEADING_TICKET.exec(title)?.[1];
  return titled.includes(leading)
    ? { tickets: [leading], maybe: [] }
    : { tickets: [], maybe: titled };
}

/** The one ticket of a session, counting the tasks it delegated whose titles name theirs. */
function ticketOfSession(session, refs) {
  const delegated = session.delegations.map((task) => ({
    tickets: ticketsOfTitle(task.input, refs)?.tickets ?? [],
  }));
  return ownTicket(session, delegated);
}

/**
 * The ticket a task is for: the one its title names; else the only one that its brief and the
 * delegating session name between them. Otherwise nobody's, and `maybe` lists what it could be.
 */
function ticketsOfTask(task, refs) {
  const titled = ticketsOfTitle(task.input, refs);
  if (titled) {
    return titled;
  }
  const owners = [
    ...new Set(task.holders.map((holder) => ticketOfSession(holder, refs)).filter(Boolean)),
  ];
  const named = refs.text(String(task.input.task ?? ""));
  const candidates = [...new Set([...named, ...owners])];
  return candidates.length === 1
    ? { tickets: candidates, maybe: [] }
    : { tickets: [], maybe: candidates };
}

/** The sessions that could be the log of a task: the whole brief, the same title, soon after. */
function childrenOf(task, sessions) {
  const brief = collapse(task.input.task);
  if (brief.length < CHILD.shortestBrief) {
    return [];
  }
  const title = String(task.input.title ?? "");
  const asked = Date.parse(task.at);
  return sessions.filter((session) => {
    const after = Date.parse(session.first) - asked;
    return (
      !task.holders.includes(session) &&
      session.opening?.includes(brief) &&
      (!session.title || !title || session.title === title) &&
      after >= 0 &&
      after <= CHILD.minutes * 60_000
    );
  });
}

/** Tasks that share a possible child session, grouped; `tasks` stay in the order they were asked. */
function contested(tasks) {
  const groups = [];
  for (const task of tasks) {
    const touching = groups.filter((group) => task.children.some((c) => group.children.has(c)));
    const group = {
      tasks: [...touching.flatMap((g) => g.tasks), task],
      children: new Set([...touching.flatMap((g) => [...g.children]), ...task.children]),
    };
    for (const old of touching) {
      groups.splice(groups.indexOf(old), 1);
    }
    groups.push(group);
  }
  return groups;
}

/**
 * Gives the sessions of one group to its tasks. Tasks for the same ticket can share them in the
 * order asked. Tasks for different tickets cannot be told apart: the sessions go to none of them.
 */
function assignChildren(group, refs) {
  group.tasks.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  for (const task of group.tasks) {
    Object.assign(task, ticketsOfTask(task, refs));
  }
  const children = [...group.children].sort((a, b) =>
    String(a.first).localeCompare(String(b.first)),
  );
  const alike =
    new Set(group.tasks.map((t) => JSON.stringify([t.tickets, [...t.maybe].sort()]))).size === 1;
  const roles = new Set(group.tasks.map((t) => t.role));
  const parent = {
    role: roles.size === 1 ? group.tasks[0].role : "",
    tickets: [...new Set(group.tasks.flatMap((t) => [...t.tickets, ...t.maybe]))],
    ambiguous: !alike,
  };
  for (const child of children) {
    child.parent = parent;
  }
  if (!alike) {
    return;
  }
  const free = new Set(children);
  for (const task of group.tasks) {
    const child = children.find((c) => free.has(c) && task.children.includes(c));
    if (!child) {
      continue;
    }
    free.delete(child);
    task.hasLog = true;
    task.ended = child.last;
    // Nothing on the asking side names a ticket: the session it started may.
    if (task.tickets.length === 0 && task.maybe.length === 0) {
      const named = ticketOfSession(child, refs);
      task.tickets = named ? [named] : [];
    }
  }
}

/** Gives every delegated task its ticket and the session it started, then drops all text. */
function matchDelegations(sessions, refs) {
  const byCall = new Map();
  for (const owner of sessions) {
    for (const task of owner.delegations) {
      // The same call in a resumed or forked session is the same task.
      const known = byCall.get(task.useId);
      if (known) {
        known.holders.push(owner);
      } else {
        byCall.set(task.useId, { ...task, ...roleOf(task.input), holders: [owner], hasLog: false });
      }
    }
  }
  const tasks = [...byCall.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  for (const task of tasks) {
    task.children = childrenOf(task, sessions);
  }
  const groups = contested(tasks.filter((task) => task.children.length > 0));
  // A delegating session may itself have been delegated: settle the group that started it first.
  const startedBy = new Map(groups.flatMap((g) => [...g.children].map((child) => [child, g])));
  const settled = new Set();
  const settle = (group) => {
    if (settled.has(group)) {
      return;
    }
    settled.add(group);
    for (const holder of group.tasks.flatMap((task) => task.holders)) {
      if (startedBy.has(holder)) {
        settle(startedBy.get(holder));
      }
    }
    assignChildren(group, refs);
  };
  groups.forEach(settle);
  for (const task of tasks.filter((t) => t.children.length === 0)) {
    Object.assign(task, ticketsOfTask(task, refs));
  }
  for (const session of sessions) {
    session.delegations = session.delegations.map(({ useId }) => {
      const { role, unclear, tickets, maybe, at, ended, hasLog } = byCall.get(useId);
      return { key: useId, role, unclear, tickets, maybe, at, ended, hasLog };
    });
    delete session.opening;
    delete session.title;
  }
}

/**
 * @param {string[]} folders log folders: each holds `<session>.jsonl` and `<session>/subagents/`
 * @param {ReturnType<typeof import("./flow-baseline.mjs").ticketReferences>} refs
 * @param {{ holds?: (directory: string) => boolean }} [options] given, only sessions that ran there
 * @returns {{ sessions: any[], leftOut: { elsewhere: number, unconfirmed: number },
 *   unconfirmed: { span: number[] | null, unreadable: number }[] }}
 */
export function readSessions(folders, refs, { holds } = {}) {
  const read = folders.flatMap((folder) =>
    readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
      .map((entry) => readSession(join(folder, entry.name), refs, holds)),
  );
  const unconfirmed = read.filter((r) => r.leftOut === "unconfirmed");
  const counts = {
    elsewhere: read.filter((r) => r.leftOut === "elsewhere").length,
    unconfirmed: unconfirmed.length,
  };
  const sessions = read.filter((r) => !("leftOut" in r));
  sessions.sort((a, b) => String(a.first).localeCompare(String(b.first)));
  matchDelegations(sessions, refs);
  return { sessions, leftOut: counts, unconfirmed };
}
