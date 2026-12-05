/**
 * The baseline of the flow (harness-v2/24): review rounds, tokens and stops per ticket, each with its
 * source. Pure functions over reduced facts: numbers, ticket ids and flags, never log text.
 *
 * A number that cannot be found is `null` and prints as "unknown". A number known to be incomplete
 * carries `atLeast`. Zero is printed only where the whole run was observed.
 */

export const TICKET_ID = /^(?:[a-z][a-z0-9-]*\/\d{2}|[A-Z][A-Z0-9]*-\d+)$/;

const TITLE_TICKET = /^([a-z][a-z0-9-]*\/\d{2}|[A-Z][A-Z0-9]*-\d+)\s*:/;
const TICKET_FILE = /^(?:\.scratch|tracker)\/([^/]+)\/issues\/(\d{2})-[^/]*\.md$/;
const NOT_CODE = /^(?:\.scratch|tracker|docs)\/|\.md$/;

/**
 * The ticket a pull request built: named by its title, or the one ticket file it changes next to
 * code. A pull request that only writes or edits tickets built none.
 */
export function ticketOfPullRequest(pr) {
  const titled = TITLE_TICKET.exec(pr.title ?? "");
  if (titled) {
    return titled[1];
  }
  const paths = (pr.files ?? []).map((file) => file.path);
  const tickets = new Set(
    paths.flatMap((path) => {
      const m = TICKET_FILE.exec(path);
      return m && m[1] !== "triage" ? [`${m[1]}/${m[2]}`] : [];
    }),
  );
  return tickets.size === 1 && paths.some((path) => !NOT_CODE.test(path))
    ? [...tickets][0]
    : undefined;
}

const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const alternation = (words) =>
  [...words]
    .sort((a, b) => b.length - a.length)
    .map(literal)
    .join("|");

/**
 * How a ticket is recognised in a title, a branch name or a pull request number.
 * @param {{ efforts: Iterable<string>, pullRequests: any[], primaryRepo: string, named: string[] }} input
 */
export function ticketReferences({ efforts, pullRequests, primaryRepo, named }) {
  const byNumber = new Map();
  const byBranch = new Map();
  const known = [...named];
  for (const pr of pullRequests) {
    const ticket = ticketOfPullRequest(pr);
    if (!ticket) {
      continue;
    }
    known.push(ticket);
    byNumber.set(`${pr.repo}#${pr.number}`, ticket);
    byBranch.set(pr.headRefName, ticket);
  }
  const folders = new Set(efforts);
  const keys = new Set();
  for (const ticket of known) {
    if (ticket.includes("/")) {
      folders.add(ticket.split("/")[0]);
    } else {
      keys.add(ticket.slice(0, ticket.lastIndexOf("-")));
    }
  }
  const inText = folders.size
    ? new RegExp(`(?<![\\w.-])(${alternation(folders)})/(\\d{2})(?!\\d)`, "g")
    : null;
  const inBranch = folders.size
    ? new RegExp(`(?:^|/)(${alternation(folders)})-(\\d{2})(?=-|$)`, "g")
    : null;
  const keyed = keys.size ? new RegExp(`\\b(${alternation(keys)})-(\\d+)\\b`, "gi") : null;
  const keyedIds = (text) =>
    keyed ? [...text.matchAll(keyed)].map((m) => `${m[1].toUpperCase()}-${m[2]}`) : [];

  const pullRequest = (repo, number) => byNumber.get(`${repo}#${number}`);
  return {
    pullRequest,
    text(text) {
      const found = inText ? [...text.matchAll(inText)].map((m) => `${m[1]}/${m[2]}`) : [];
      found.push(...keyedIds(text));
      for (const m of text.matchAll(/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/g)) {
        found.push(pullRequest(m[1], m[2]));
      }
      for (const m of text.matchAll(/\b(?:PRs?|pull requests?)\s*#?(\d+)\b/gi)) {
        found.push(pullRequest(primaryRepo, m[1]));
      }
      return [...new Set(found.filter(Boolean))];
    },
    branch(name) {
      if (byBranch.has(name)) {
        return [byBranch.get(name)];
      }
      const found = inBranch ? [...name.matchAll(inBranch)].map((m) => `${m[1]}/${m[2]}`) : [];
      return [...new Set([...found, ...keyedIds(name)])];
    },
  };
}

/** The last `count` tickets with a merged pull request, newest merge first. */
export function lastMergedTickets(pullRequests, { primaryRepo, lane, count }) {
  const merged = new Map();
  for (const pr of pullRequests) {
    const intoLane = pr.repo !== primaryRepo || !pr.baseRefName || pr.baseRefName === lane;
    const ticket = ticketOfPullRequest(pr);
    if (!ticket || !pr.mergedAt || !intoLane) {
      continue;
    }
    if (!merged.has(ticket) || merged.get(ticket) < pr.mergedAt) {
      merged.set(ticket, pr.mergedAt);
    }
  }
  return [...merged]
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, count)
    .map(([ticket]) => ticket);
}

/**
 * Whose session it is. One ticket: its numbers count for that ticket. Several: shared, never split.
 * None: unassigned.
 */
export function assign(session) {
  const worked = new Set([
    ...session.delegations.flatMap((task) => task.tickets),
    ...session.linkTickets,
  ]);
  if (worked.size >= 2) {
    return {
      kind: "shared",
      tickets: new Set([...worked, ...session.titleTickets, ...session.branchTickets]),
    };
  }
  const strongestFirst = [
    session.parent?.tickets ?? [],
    session.titleTickets,
    [...session.branchTickets],
    session.openingTickets,
    [...worked],
  ];
  const tickets = new Set(strongestFirst.find((candidates) => candidates.length > 0) ?? []);
  const kind = tickets.size === 1 ? "ticket" : tickets.size > 1 ? "shared" : "unassigned";
  return { kind, tickets };
}

/** A session that built: it changed files and was not started to review or design. */
function built(session) {
  if (!session.edited) {
    return false;
  }
  return session.parent?.role ? session.parent.role === "implementation" : !session.reviewLike;
}

const found = (value, source, atLeast = false, parts = undefined) => ({
  value,
  atLeast,
  source,
  ...(parts && { parts }),
});
const unknown = (source) => ({ value: null, atLeast: false, source: `not found: ${source}` });

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** Rounds, tokens and stops the run log holds for one ticket; a number it does not hold is left out. */
function fromRunLog(ticket, events) {
  const own = events.filter((e) => e.issue === ticket);
  const out = {};

  const audits = own.filter((e) => e.event === "audit").length;
  if (audits > 0) {
    out.rounds = found(audits, `run log: ${plural(audits, "audit")}`);
  }

  const results = own.filter((e) => e.event === "result");
  const counted = results.filter(
    (e) => Number.isInteger(e.tokensIn) || Number.isInteger(e.tokensOut),
  );
  if (counted.length > 0) {
    const input = counted.reduce((sum, e) => sum + (e.tokensIn ?? 0), 0);
    const output = counted.reduce((sum, e) => sum + (e.tokensOut ?? 0), 0);
    const missing = results.length - counted.length;
    out.tokens = found(
      input + output,
      `run log: ${plural(counted.length, "result")} with tokens${missing > 0 ? `, ${missing} without` : ""}`,
      missing > 0,
      { input, output },
    );
  }

  const ends = own.filter((e) => e.event === "end");
  if (ends.length > 0) {
    const stopped = ends.filter((e) => e.status === "Blocked" || e.reason === "needs-human").length;
    out.stops = found(stopped, `run log: ${plural(ends.length, "end line")}`);
  }
  return out;
}

const VERDICT_HEAD = /^[\s#>*_`-]*(?:re-?)?(?:review|verdict)\b/i;
const VERDICT_WORD =
  /\b(?:green|amber|red|pass(?:ed|es)?|fail(?:ed|s)?|approved?|changes requested)\b/i;

/** A comment or review body that gives a review verdict. */
export function isVerdict(body = "") {
  const head = body.split("\n").find((line) => line.trim()) ?? "";
  return (VERDICT_HEAD.test(head) && VERDICT_WORD.test(head)) || /^AUDIT-RESULT\b/m.test(body);
}

/** The times of the verdicts on one pull request. */
export function verdictsOn({ comments = [], reviews = [] }) {
  return [
    ...comments.filter((c) => isVerdict(c.body)).map((c) => c.createdAt),
    ...reviews
      .filter((r) => ["APPROVED", "CHANGES_REQUESTED"].includes(r.state) || isVerdict(r.body))
      .map((r) => r.submittedAt),
  ];
}

/**
 * Review tasks, plus the verdicts on the pull requests that are not the posted result of one: each
 * verdict is paired with the latest review task started before it that has none yet.
 */
function rounds(tasks, verdicts, unreadable) {
  const open = tasks.map((task) => task.at).sort();
  const apart = [];
  for (const verdict of [...verdicts].sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
    const index = open.findLastIndex((at) => String(at) <= String(verdict.at));
    if (index === -1) {
      apart.push(verdict);
    } else {
      open.splice(index, 1);
    }
  }
  const total = tasks.length + apart.length;
  const sources = [];
  if (tasks.length > 0) {
    sources.push(`session logs: ${plural(tasks.length, "review task")}`);
  }
  if (apart.length > 0) {
    const on = [...new Set(apart.map((v) => v.pullRequest))].join(", ");
    sources.push(
      `pull request comments and reviews: ${plural(apart.length, "verdict")} not tied to a task (${on})`,
    );
  } else if (verdicts.length > 0) {
    sources.push(
      `pull request comments: ${plural(verdicts.length, "verdict")}, each tied to a task`,
    );
  }
  if (unreadable.length > 0) {
    sources.push(`could not read ${unreadable.join(", ")}`);
  }
  if (total === 0) {
    return unknown(
      [
        "no review task in the logs, no verdict comment or review on a pull request",
        ...sources,
      ].join("; "),
    );
  }
  return found(total, sources.join("; "), unreadable.length > 0);
}

const sumTokens = (messages) => {
  const parts = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 };
  for (const usage of messages.values()) {
    for (const key of Object.keys(parts)) {
      parts[key] += usage[key];
    }
  }
  return { total: parts.input + parts.cacheWrite + parts.cacheRead + parts.output, parts };
};

const merge = (sessions) => new Map(sessions.flatMap((s) => [...s.messages]));
const unique = (items, key) => [...new Map(items.map((item) => [key(item), item])).values()];

/** Tokens and stops of one ticket as the session logs of this machine show them. */
function fromSessions(ticket, assigned) {
  const own = assigned.filter((s) => s.of.kind === "ticket" && s.of.tickets.has(ticket));
  const shared = assigned.filter((s) => s.of.kind === "shared" && s.of.tickets.has(ticket));
  const tasks = unique(
    assigned.flatMap((s) => s.delegations).filter((task) => task.tickets.includes(ticket)),
    (task) => task.key,
  );
  const withoutLog = tasks.filter((task) => !task.hasLog).length;
  const gaps = [];
  if (own.length > 0 && !own.some(built)) {
    gaps.push("no building session of this ticket alone");
  }
  if (shared.length > 0) {
    gaps.push(`${plural(shared.length, "shared session")} not added`);
  }
  if (withoutLog > 0) {
    gaps.push(`${plural(withoutLog, "delegated task")} without a log`);
  }
  const incomplete = gaps.length > 0;
  const trail = gaps.map((gap) => `; ${gap}`).join("");
  const none = own.length === 0 ? "no session of this ticket alone in the logs" : null;

  const { total, parts } = sumTokens(merge(own));
  const tokens =
    total > 0
      ? found(
          total,
          `session logs: ${plural(own.length, "session")} of this ticket alone${trail}`,
          incomplete,
          parts,
        )
      : unknown(`${none ?? "no token counts in its sessions"}${trail}`);

  const asks = unique(
    [
      ...own.flatMap((s) => s.asks),
      ...shared
        .flatMap((s) => s.asks)
        .filter((ask) => ask.tickets.length === 1 && ask.tickets[0] === ticket),
    ],
    (ask) => ask.id,
  );
  const counts = {
    questions: asks.filter((a) => a.kind === "question").length,
    secrets: asks.filter((a) => a.kind === "secret").length,
    replies: new Set(own.flatMap((s) => s.replies)).size,
  };
  const count = counts.questions + counts.secrets + counts.replies;
  const said = `session logs: ${plural(counts.questions, "question")}, ${plural(counts.secrets, "secret card")}, ${plural(counts.replies, "reply", "replies")} after a turn had ended${trail}`;
  const stops =
    count > 0 || (own.length > 0 && !incomplete)
      ? found(count, said, incomplete, counts)
      : unknown(`${none ?? "no stop seen, but the run was not seen whole"}${trail}`);

  return { tasks: tasks.filter((task) => task.role.startsWith("review")), tokens, stops };
}

/** The first source that has the number; the unknowns say what was looked for. */
function prefer(runLog, other) {
  if (runLog) {
    return runLog;
  }
  return other.value === null ? { ...other, source: `${other.source}; no run log events` } : other;
}

/**
 * @param {{ ticket: string, events: any[], sessions: any[], pullRequests: any[],
 *   discussion: (pr: any) => { comments?: any[], reviews?: any[] } | null }} input
 *   `sessions` carry `of`, the result of {@link assign}.
 */
export function measureTicket({ ticket, events, sessions, pullRequests, discussion }) {
  const log = fromRunLog(ticket, events);
  const own = pullRequests.filter((pr) => ticketOfPullRequest(pr) === ticket);
  const seen = fromSessions(ticket, sessions);

  let reviewed = log.rounds;
  if (!reviewed) {
    const verdicts = [];
    const unreadable = [];
    for (const pr of own) {
      const name = `${pr.repo}#${pr.number}`;
      const said = discussion(pr);
      if (said) {
        verdicts.push(...verdictsOn(said).map((at) => ({ at, pullRequest: name })));
      } else {
        unreadable.push(name);
      }
    }
    reviewed = prefer(null, rounds(seen.tasks, verdicts, unreadable));
  }

  const mergedAt = own
    .map((pr) => pr.mergedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  return {
    ticket,
    mergedAt: mergedAt ?? null,
    pullRequests: own.map((pr) => `${pr.repo}#${pr.number}`),
    rounds: reviewed,
    tokens: prefer(log.tokens, seen.tokens),
    stops: prefer(log.stops, seen.stops),
  };
}

/** What the logs hold that no ticket gets: shared and unassigned sessions. */
export function notAttributed(sessions) {
  const summary = (kind) => {
    const own = sessions.filter((s) => s.of.kind === kind);
    const asks = unique(
      own.flatMap((s) => s.asks).filter((ask) => kind !== "shared" || ask.tickets.length !== 1),
      (ask) => ask.id,
    );
    return {
      sessions: own.length,
      tokens: sumTokens(merge(own)).total,
      questions: asks.filter((a) => a.kind === "question").length,
      secrets: asks.filter((a) => a.kind === "secret").length,
      replies: new Set(own.flatMap((s) => s.replies)).size,
    };
  };
  return { shared: summary("shared"), unassigned: summary("unassigned") };
}

export function coverage(tickets) {
  const having = (key) => tickets.filter((t) => t[key].value !== null).length;
  return {
    tickets: tickets.length,
    withAny: tickets.filter((t) => [t.rounds, t.tokens, t.stops].some((m) => m.value !== null))
      .length,
    rounds: having("rounds"),
    tokens: having("tokens"),
    stops: having("stops"),
  };
}

export function method(approver) {
  return [
    "A merged ticket is one with a merged pull request: its title starts with the ticket, or it changes exactly one ticket file next to code. Pull requests that only write tickets or documents under another title are not counted.",
    "Each number comes from the run log when it has it, otherwise from session logs of this machine and from pull request comments and reviews.",
    "A round is one review that was asked for or answered: a delegated task with the role review (a repeated request or a refused call is not one), plus each verdict comment or review on the ticket's pull requests that is not the posted result of such a task. A verdict is a GitHub approval or change request, or a comment or review whose first line starts with Review or Verdict and names an outcome. A review run any other way counts only if its verdict is on the pull request. With a run log, a round is one audit line.",
    "Tokens are the input, cache write, cache read and output tokens of every model message in the sessions of the ticket and their subagents, each message once. Cache reads are most of the sum. Requests the application makes beside the conversation, such as titles and summaries, and sessions of other providers or machines are not in it. With a run log, tokens are the input and output of its results.",
    `A stop is a point where a run waited for ${approver}: a question card, a secret card, or a message typed by a person after the run had ended its turn. The opening message, messages from other agents, and notices the application writes are not stops. A typed message after the work was handed back is counted too. With a run log, a stop is an end line that is blocked or needs a person.`,
    "Session logs are Claude Code logs on this machine, read only from folders named after this repository, or from the folders given with --logs. A session started in a subfolder of a checkout, or in a removed worktree with a name of one's own, is not found by default.",
    "A session belongs to a ticket by the task that started it, its title, its branch, its first message or the pull requests it worked on. A session that delegated or linked work on several tickets is shared: it is not split, and only a question or secret card that names one ticket counts for that ticket.",
    `"unknown" means the number was not found. "at least" means a part is known to be missing. Zero stops is written only when a session that changed files for the ticket alone was seen, no shared session touched the ticket and every delegated task has a log. Rounds are never written as zero.`,
  ];
}

const number = (n) => n.toLocaleString("en-US");

function value(metric) {
  if (metric.value === null) {
    return "unknown";
  }
  return `${metric.atLeast ? "at least " : ""}${number(metric.value)}`;
}

const PART_NAMES = {
  input: "input",
  cacheWrite: "cache write",
  cacheRead: "cache read",
  output: "output",
};

function tokenParts(metric) {
  if (!metric.parts) {
    return "";
  }
  return ` (${Object.entries(metric.parts)
    .map(([key, n]) => `${PART_NAMES[key]} ${number(n)}`)
    .join(", ")})`;
}

const apartLine = (name, s) =>
  `- ${name}: ${plural(s.sessions, "session")}, ${number(s.tokens)} tokens, ${plural(s.questions, "question")}, ${plural(s.secrets, "secret card")}, ${plural(s.replies, "reply", "replies")} after a turn had ended`;

export function renderText(report) {
  const lines = [`Flow baseline, ${report.generatedAt}`, "", "Method"];
  lines.push(...report.method.map((line) => `- ${line}`));
  lines.push("", `Tickets (${report.tickets.length})`);
  for (const t of report.tickets) {
    const prs = t.pullRequests.length > 0 ? `  (${t.pullRequests.join(", ")})` : "";
    const merged = t.mergedAt ? `  merged ${t.mergedAt}` : "";
    lines.push("", `${t.ticket}${merged}${prs}`);
    lines.push(`  review rounds: ${value(t.rounds)}  [${t.rounds.source}]`);
    lines.push(`  tokens: ${value(t.tokens)}${tokenParts(t.tokens)}  [${t.tokens.source}]`);
    lines.push(`  stops for ${report.approver}: ${value(t.stops)}  [${t.stops.source}]`);
  }
  const c = report.coverage;
  lines.push(
    "",
    "Coverage",
    `- ${plural(c.tickets, "ticket")}; with at least one number: ${c.withAny}; with review rounds: ${c.rounds}; with tokens: ${c.tokens}; with stops: ${c.stops}`,
    `- run log: ${report.runLog.events > 0 ? `${report.runLog.events} events, ${report.runLog.matching} for these tickets` : "not found or empty"}`,
    report.logs.sessions > 0
      ? `- session logs: ${plural(report.logs.folders, "folder")}, ${plural(report.logs.sessions, "session")}, from ${report.logs.from} to ${report.logs.to}, ${plural(report.logs.unreadableLines, "unreadable line")}`
      : `- session logs: none read (${report.logs.note})`,
    ...report.problems.map((problem) => `- ${problem}`),
    "",
    "In the logs but given to no ticket",
    apartLine("sessions shared by several tickets", report.apart.shared),
    apartLine("sessions with no ticket", report.apart.unassigned),
  );
  return lines.join("\n");
}
