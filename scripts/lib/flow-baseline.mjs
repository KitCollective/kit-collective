/**
 * The baseline of the flow (harness-v2/24): review rounds, tokens and stops per ticket, each with its
 * source. Pure functions over reduced facts: numbers, ticket ids and flags, never log text.
 *
 * A number that cannot be found is `null` and prints as "unknown". A number that is or may be
 * incomplete carries `atLeast`. Zero is printed only where the whole run was observed.
 */

export const TICKET_ID = /^(?:[a-z][a-z0-9-]*\/\d{2}|[A-Z][A-Z0-9]*-\d+)$/;

/** Branches that carry other tickets' work: a pull request with one as its head built no ticket. */
export const laneBranches = (config) =>
  new Set([...Object.values(config.lanes ?? {}), "main", "master"]);

const TITLE_TICKET = /^([a-z][a-z0-9-]*\/\d{2}|[A-Z][A-Z0-9]*-\d+)\s*:/;
const TICKET_FILE = /^(?:\.scratch|tracker)\/([^/]+)\/issues\/(\d{2})-[^/]*\.md$/;
const NOT_CODE = /^(?:\.scratch|tracker|docs)\/|\.md$/;
const PLANNING_FILE = /^(?:\.scratch|tracker)\//;

const pathsOf = (pr) => (pr.files ?? []).map((file) => file.path);

/** A pull request whose files all lie under `.scratch/` or `tracker/` writes tickets, builds none. */
function onlyPlans(pr) {
  const paths = pathsOf(pr);
  return paths.length > 0 && paths.every((path) => PLANNING_FILE.test(path));
}

const ticketFiles = (pr) => [
  ...new Set(
    pathsOf(pr).flatMap((path) => {
      const m = TICKET_FILE.exec(path);
      return m && m[1] !== "triage" ? [`${m[1]}/${m[2]}`] : [];
    }),
  ),
];

/** The ticket a pull request built: named by its title, or the one ticket file it changes next to code. */
export function ticketOfPullRequest(pr) {
  if (onlyPlans(pr)) {
    return undefined;
  }
  const titled = TITLE_TICKET.exec(pr.title ?? "");
  if (titled) {
    return titled[1];
  }
  const tickets = ticketFiles(pr);
  return tickets.length === 1 && pathsOf(pr).some((path) => !NOT_CODE.test(path))
    ? tickets[0]
    : undefined;
}

/** The tickets a pull request that only plans writes about. */
function ticketsPlanned(pr) {
  if (!onlyPlans(pr)) {
    return [];
  }
  const titled = TITLE_TICKET.exec(pr.title ?? "")?.[1];
  return [...new Set([...(titled ? [titled] : []), ...ticketFiles(pr)])];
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
  const plannedByNumber = new Map();
  const plannedByBranch = new Map();
  const known = [...named];
  for (const pr of pullRequests) {
    const ticket = ticketOfPullRequest(pr);
    if (!ticket) {
      const planned = ticketsPlanned(pr);
      if (planned.length > 0) {
        known.push(...planned);
        plannedByNumber.set(`${pr.repo}#${pr.number}`, planned);
        plannedByBranch.set(pr.headRefName, planned);
      }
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
    /** The tickets a planning pull request, or its branch, writes about. */
    planned: (repo, number) => plannedByNumber.get(`${repo}#${number}`) ?? [],
    plannedOn: (name) => (byBranch.has(name) ? [] : (plannedByBranch.get(name) ?? [])),
    branch(name) {
      if (byBranch.has(name)) {
        return [byBranch.get(name)];
      }
      if (plannedByBranch.has(name)) {
        return [];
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
  // A session that fits delegated tasks of several tickets is none's alone.
  if (session.parent?.ambiguous) {
    const tickets = new Set(session.parent.tickets);
    return { kind: tickets.size > 0 ? "shared" : "unassigned", tickets };
  }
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
  // A session that wrote a ticket's planning pull request and built nothing is not that ticket's.
  const planningOnly = (ticket) =>
    session.planned.has(ticket) &&
    !session.edited &&
    !session.linkTickets.has(ticket) &&
    !session.delegations.some((task) => task.tickets.includes(ticket));
  const strongestFirst = [
    session.parent?.tickets ?? [],
    session.titleTickets,
    [...session.branchTickets],
    session.openingTickets,
  ].map((candidates) => candidates.filter((ticket) => !planningOnly(ticket)));
  const named = strongestFirst.find((candidates) => candidates.length > 0);
  const tickets = new Set(named ?? worked);
  if (tickets.size === 0) {
    return { kind: "unassigned", tickets };
  }
  // Tied only by what it worked on, and it also linked a pull request of no ticket: not one's alone.
  const several = tickets.size > 1 || (!named && session.linkedOther);
  return { kind: several ? "shared" : "ticket", tickets };
}

/** The one ticket a session is about, given what it is known to have delegated; else `null`. */
export function ownTicket(session, delegated) {
  const { kind, tickets } = assign({ ...session, delegations: delegated });
  return kind === "ticket" ? [...tickets][0] : null;
}

/** A session that built: it changed other files than tickets and was not started to review or design. */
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

/** How many of a result's two token counts are numbers. */
const tokenSides = (e) => [e.tokensIn, e.tokensOut].filter(Number.isInteger).length;

/** What the run log's lines for one ticket show to be missing from it. */
function runLogGaps(own, torn) {
  const gaps = [];
  let open = false;
  let abandoned = false;
  for (const e of own) {
    if (e.event === "start") {
      abandoned ||= open;
      open = true;
    } else if (e.event === "end") {
      open = false;
    }
  }
  if (open || abandoned) {
    gaps.push("a start line without its end line");
  } else if (own.length > 0 && !own.some((e) => e.event === "end")) {
    gaps.push("no end line");
  }
  const results = own.filter((e) => e.event === "result");
  if (own.length > 0 && results.length === 0) {
    gaps.push("no result line");
  }
  const perStep = new Map();
  for (const e of own.filter((e) => e.event === "spawn" || e.event === "result")) {
    perStep.set(e.step, (perStep.get(e.step) ?? 0) + (e.event === "spawn" ? 1 : -1));
  }
  const unanswered = [...perStep.values()].reduce((sum, n) => sum + Math.max(0, n), 0);
  if (unanswered > 0) {
    gaps.push(`${plural(unanswered, "spawn")} without a result`);
  }
  const empty = results.filter((e) => tokenSides(e) === 0).length;
  if (empty > 0) {
    gaps.push(`${plural(empty, "result")} with no token count`);
  }
  if (torn > 0) {
    gaps.push(plural(torn, "unreadable line"));
  }
  return gaps;
}

/** Rounds, tokens and stops the run log holds for one ticket; a number it does not hold is left out. */
function fromRunLog(ticket, events, torn) {
  const own = events.filter((e) => e.issue === ticket);
  const gaps = runLogGaps(own, torn);
  const trail = (list) => list.map((gap) => `; ${gap}`).join("");
  const out = { gaps };

  const audits = own.filter((e) => e.event === "audit").length;
  if (audits > 0) {
    out.rounds = found(
      audits,
      `run log: ${plural(audits, "audit")}${trail(gaps)}`,
      gaps.length > 0,
    );
  }

  const results = own.filter((e) => e.event === "result");
  const counted = results.filter((e) => tokenSides(e) > 0);
  if (counted.length > 0) {
    const sum = (key) =>
      counted.reduce((total, e) => total + (Number.isInteger(e[key]) ? e[key] : 0), 0);
    const input = sum("tokensIn");
    const output = sum("tokensOut");
    const partial = results.filter((e) => tokenSides(e) === 1).length;
    const missing = [
      ...(partial > 0 ? [`${plural(partial, "result")} with a token count missing`] : []),
      ...gaps,
    ];
    out.tokens = found(
      input + output,
      `run log: ${plural(counted.length, "result")} with tokens${trail(missing)}`,
      missing.length > 0,
      { input, output },
    );
  }

  const ends = own.filter((e) => e.event === "end");
  const stopped = ends.filter((e) => e.status === "Blocked" || e.reason === "needs-human").length;
  if (ends.length > 0 && (stopped > 0 || gaps.length === 0)) {
    out.stops = found(
      stopped,
      `run log: ${plural(ends.length, "end line")}${trail(gaps)}`,
      gaps.length > 0,
    );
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

/** How long after a review task a verdict can be its posted result. */
export const VERDICT_WINDOW = { minutes: 60, hours: 24 };

/**
 * Whether a verdict is the posted result of a task: `is` within an hour of the task's session ending
 * (of the call, without a log) and within a day of the call; `may` a little outside that; else `not`.
 */
function postedResult(task, verdict) {
  const asked = Date.parse(task.at);
  const at = Date.parse(verdict.at);
  const soon = Date.parse(task.ended ?? task.at) + VERDICT_WINDOW.minutes * 60_000;
  const day = asked + VERDICT_WINDOW.hours * 3_600_000;
  if (!(at >= asked)) {
    return "not";
  }
  if (at <= soon && at <= day) {
    return "is";
  }
  return at <= soon || at <= day ? "may" : "not";
}

/**
 * Review tasks, plus the verdicts on the pull requests that are not the posted result of one. Each
 * task takes one verdict at most: the latest task that surely posted it, else one that may have.
 */
function rounds(tasks, verdicts, unreadable, gaps) {
  const open = [...tasks].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const apart = [];
  let doubtful = 0;
  for (const verdict of [...verdicts].sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
    const sure = open.findLastIndex((task) => postedResult(task, verdict) === "is");
    const index =
      sure === -1 ? open.findLastIndex((task) => postedResult(task, verdict) === "may") : sure;
    if (index === -1) {
      apart.push(verdict);
    } else {
      open.splice(index, 1);
      doubtful += sure === -1 ? 1 : 0;
    }
  }
  const doubts =
    doubtful > 0 ? [`${plural(doubtful, "verdict")} that may be a task's result, not counted`] : [];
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
  } else if (verdicts.length > 0 && doubtful === 0) {
    sources.push(
      `pull request comments: ${plural(verdicts.length, "verdict")}, each tied to a task`,
    );
  }
  sources.push(...doubts);
  if (unreadable.length > 0) {
    sources.push(`could not read ${unreadable.join(", ")}`);
  }
  sources.push(...gaps);
  if (total === 0) {
    return unknown(
      [
        "no review task in the logs, no verdict comment or review on a pull request",
        ...sources,
      ].join("; "),
    );
  }
  return found(total, sources.join("; "), unreadable.length + gaps.length + doubts.length > 0);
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

/**
 * A resumed or forked session repeats the records it started from. Within one ticket, or one of the
 * two groups apart, they count once. Held by sessions of different ones, they count for none.
 */
export function settleCopies(sessions) {
  const groupOf = (s) => (s.of.kind === "ticket" ? [...s.of.tickets][0] : s.of.kind);
  const askGroup = (s, ask) =>
    s.of.kind === "shared" && ask.tickets.length === 1 ? ask.tickets[0] : groupOf(s);
  const strays = (items) => {
    const groups = new Map();
    for (const [id, group] of sessions.flatMap(items)) {
      groups.set(id, (groups.get(id) ?? new Set()).add(group));
    }
    return new Set([...groups].filter(([, held]) => held.size > 1).map(([id]) => id));
  };
  const messages = strays((s) => [...s.messages.keys()].map((id) => [id, groupOf(s)]));
  const asks = strays((s) => s.asks.map((ask) => [ask.id, askGroup(s, ask)]));
  const replies = strays((s) => s.replies.map((id) => [id, groupOf(s)]));

  const all = merge(sessions);
  const asked = unique(
    sessions.flatMap((s) => s.asks).filter((ask) => asks.has(ask.id)),
    (ask) => ask.id,
  );
  const copied = {
    messages: messages.size,
    tokens: sumTokens(new Map([...all].filter(([id]) => messages.has(id)))).total,
    questions: asked.filter((a) => a.kind === "question").length,
    secrets: asked.filter((a) => a.kind === "secret").length,
    replies: replies.size,
  };
  const settled = sessions.map((s) => {
    const kept = {
      messages: new Map([...s.messages].filter(([id]) => !messages.has(id))),
      asks: s.asks.filter((ask) => !asks.has(ask.id)),
      replies: s.replies.filter((id) => !replies.has(id)),
    };
    const withheld =
      s.messages.size -
      kept.messages.size +
      (s.asks.length - kept.asks.length) +
      (s.replies.length - kept.replies.length);
    return { ...s, ...kept, withheld };
  });
  return { sessions: settled, copied };
}

/**
 * How many left-out session files may have run for a ticket: those whose span overlaps the ticket's,
 * from the first record of the sessions tied to it to its merge or their last record. A span that
 * cannot be known, on either side, overlaps.
 */
function overlapping(leftOut, related, mergedAt) {
  const times = related
    .flatMap((s) => [s.first, s.last])
    .map(Date.parse)
    .filter(Number.isFinite);
  const known = times.length > 0 && Boolean(mergedAt);
  const from = known ? Math.min(...times) : -Infinity;
  const to = known ? Math.max(...times, Date.parse(mergedAt)) : Infinity;
  return leftOut.filter(({ span }) => !span || (span[0] <= to && span[1] >= from)).length;
}

/** Everything that keeps the session logs from showing the whole run of one ticket. */
function sessionGaps({ own, shared, related, tasks, unsure, strays, missing }) {
  const gaps = [];
  if (own.length === 0) {
    gaps.push("no session of this ticket alone in the logs");
  } else if (!own.some(built)) {
    gaps.push("no building session of this ticket alone");
  }
  if (shared.length > 0) {
    gaps.push(`${plural(shared.length, "shared session")} not added`);
  }
  const withoutLog = tasks.filter((task) => !task.hasLog).length;
  if (withoutLog > 0) {
    gaps.push(`${plural(withoutLog, "delegated task")} without a log`);
  }
  if (unsure.length > 0) {
    gaps.push(
      `${plural(unsure.length, "delegated task")} that could be another ticket's, not counted`,
    );
  }
  const torn = related.reduce((sum, s) => sum + s.unreadable, 0);
  if (torn > 0) {
    gaps.push(`${plural(torn, "unreadable line")} in its sessions`);
  }
  const copied = [...own, ...shared].reduce((sum, s) => sum + (s.withheld ?? 0), 0);
  if (copied > 0) {
    gaps.push(`${plural(copied, "copied record")} also held elsewhere, not added`);
  }
  if (strays > 0) {
    gaps.push(`${plural(strays, "session file")} left out that may have run for it`);
  }
  return [...gaps, ...missing];
}

/** Review tasks, tokens and stops of one ticket as the session logs of this machine show them. */
function fromSessions(ticket, assigned, { missing, leftOut, mergedAt }) {
  const own = assigned.filter((s) => s.of.kind === "ticket" && s.of.tickets.has(ticket));
  const shared = assigned.filter((s) => s.of.kind === "shared" && s.of.tickets.has(ticket));
  const delegated = unique(
    assigned.flatMap((s) => s.delegations),
    (task) => task.key,
  );
  const tasks = delegated.filter((task) => task.tickets.includes(ticket));
  const unsure = delegated.filter((task) => task.maybe.includes(ticket));
  const keys = new Set([...tasks, ...unsure].map((task) => task.key));
  const asking = assigned.filter((s) => s.delegations.some((task) => keys.has(task.key)));
  const related = [...new Set([...own, ...shared, ...asking])];

  const strays = overlapping(leftOut, related, mergedAt);
  const gaps = sessionGaps({ own, shared, related, tasks, unsure, strays, missing });
  const incomplete = gaps.length > 0;
  const trail = gaps.map((gap) => `; ${gap}`).join("");

  const { total, parts } = sumTokens(merge(own));
  const tokens =
    total > 0
      ? found(
          total,
          `session logs: ${plural(own.length, "session")} of this ticket alone${trail}`,
          incomplete,
          parts,
        )
      : unknown(`no token counts in sessions of this ticket alone${trail}`);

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
    count > 0 || !incomplete
      ? found(count, said, incomplete, counts)
      : unknown(`no stop seen, but the run was not seen whole${trail}`);

  const unclear = tasks.filter((task) => task.unclear).length;
  const roundGaps =
    unclear > 0
      ? [
          ...gaps,
          `${plural(unclear, "task")} without a role whose title mentions review, not counted`,
        ]
      : gaps;

  return { reviews: tasks.filter((t) => t.role.startsWith("review")), roundGaps, tokens, stops };
}

/**
 * The run log's number when it has one. Otherwise the other source's, which is only a minimum when
 * the run log shows that something is missing.
 */
function prefer(runLog, other, gaps) {
  if (runLog) {
    return runLog;
  }
  if (gaps.length === 0) {
    return other.value === null
      ? { ...other, source: `${other.source}; not in the run log` }
      : other;
  }
  const source = `${other.source}; run log: ${gaps.join(", ")}`;
  if (other.value === null) {
    return { ...other, source };
  }
  return other.value === 0 ? unknown(source) : { ...other, atLeast: true, source };
}

/**
 * @param {{ ticket: string, events: any[], sessions: any[], pullRequests: any[],
 *   discussion: (pr: any) => { comments?: any[], reviews?: any[] } | null,
 *   missing?: string[], leftOut?: { span: number[] | null }[], tornRunLog?: number }} input
 *   `sessions` carry `of`, the result of {@link assign}. `missing` names what was not read at all,
 *   `leftOut` the session files that could not be confirmed.
 */
export function measureTicket({
  ticket,
  events,
  sessions,
  pullRequests,
  discussion,
  missing = [],
  leftOut = [],
  tornRunLog = 0,
}) {
  const log = fromRunLog(ticket, events, tornRunLog);
  const own = pullRequests.filter((pr) => ticketOfPullRequest(pr) === ticket);
  const mergedAt = own
    .map((pr) => pr.mergedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const seen = fromSessions(ticket, sessions, { missing, leftOut, mergedAt });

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
    reviewed = prefer(null, rounds(seen.reviews, verdicts, unreadable, seen.roundGaps), log.gaps);
  }

  return {
    ticket,
    mergedAt: mergedAt ?? null,
    pullRequests: own.map((pr) => `${pr.repo}#${pr.number}`),
    rounds: reviewed,
    tokens: prefer(log.tokens, seen.tokens, log.gaps),
    stops: prefer(log.stops, seen.stops, log.gaps),
  };
}

/** What the logs hold that no ticket gets: shared and unassigned sessions, and untied reviews. */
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
  const untied = unique(
    sessions.flatMap((s) => s.delegations),
    (task) => task.key,
  ).filter(
    (task) => task.role.startsWith("review") && task.tickets.length + task.maybe.length === 0,
  );
  return {
    shared: summary("shared"),
    unassigned: summary("unassigned"),
    untiedReviews: untied.length,
  };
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

export function method({ approver, limit, defaultLimit, childMinutes }) {
  return [
    "A merged ticket is one with a merged pull request (in this repository, one into the integration branch): its title starts with the ticket, or it changes exactly one ticket file next to code. A pull request whose listed files only write under .scratch/ or tracker/ plans and builds nothing: it makes no ticket merged and adds no verdict, neither its branch nor a link to it ties a session to a ticket, and a session that linked or worked on it, changed no file outside those folders and delegated nothing for the ticket is not tied to it by title, first message or task either. A pull request whose head is a lane or default branch, such as a promotion, belongs to no ticket.",
    `Each number comes from the run log when it has it, otherwise from session logs of this machine and from pull request comments and reviews. \`gh\` lists at most ${limit} pull requests per repository and search (--limit, default ${defaultLimit}). When a list reaches the limit, or a repository cannot be listed, the choice of last merged tickets may be wrong and every number not from the run log is at least.`,
    "A round is one review that was asked for or answered: a delegated task with the role review, or with no role and a title that starts with Review and speaks of no fix (a request id repeated within a session, a copied call and a refused call add nothing), plus each verdict comment or review on the ticket's pull requests that is not the posted result of such a task. A task takes at most one verdict as its result: one that follows the call, comes no later than an hour after the task's session ended (after the call, without a log) and within a day of the call. One that meets only the hour or only the day may be the result: it adds nothing and makes the rounds at least. Any other verdict is its own round. A task without a role whose title mentions review in another way, other than as something to fix, is not counted and makes the rounds at least. A verdict is a GitHub approval or change request, a comment or review whose first line starts with Review or Verdict and names an outcome, or one with an AUDIT-RESULT line. A review run any other way, such as by a subagent inside a session, counts only if its verdict is on the pull request. With a run log, a round is one audit line.",
    "A delegated task belongs to the ticket its title names; of several, to the one the title starts with. A title that names none leaves it to the brief and the delegating session: it is a ticket's when the two together name exactly one, and when neither names any, the session it started may name it. Otherwise it is counted for no ticket, and every ticket it could be is at least.",
    `A session is a delegated task's log when its first message holds the whole brief, its title, if it has one, is the task's, and it began within ${childMinutes} minutes after the call. Sessions that fit tasks of different tickets are added to none of them. A task with no such session is without a log.`,
    "Tokens are the input, cache write, cache read and output tokens of every model message in the sessions of the ticket and their subagents, each message once: one held by sessions of different tickets or groups is added to none and listed apart. Cache reads are most of the sum. Requests the application makes beside the conversation, such as titles and summaries, and sessions of other providers or machines are not in it. With a run log, tokens are the input and output of its results.",
    `A stop is a point where a run waited for ${approver}: a question card or secret card raised by a session or its subagents, or a message, slash command or shell command typed by a person after the run had ended its turn. The opening message, a message typed while the run was working or after it was interrupted, messages from other agents and notices the application writes are not stops. A typed message after the work was handed back is counted too. With a run log, a stop is an end line that is blocked or needs a person.`,
    "Session logs are Claude Code logs on this machine, read only from folders named after this repository. A session is used only if every working directory it records is this checkout, its sibling `<repository>-private`, one of their worktrees, or lies inside one; one that started outside them is left out and counted. One that records none, leaves them after starting in one, or has unreadable lines and no readable conversation line, is left out; it makes the numbers from session logs and comments at least for every ticket whose time it may overlap. A ticket's time runs from the first record of the sessions tied to it to its merge or their last record, whichever is later; a ticket with no such session or no merge, and a left-out file with an unreadable line or no timestamp, count as overlapping. With --logs the folders given are read as they are, and working directories are not checked. A session started in a subfolder of a checkout, or in a removed worktree outside .claude/worktrees whose name is not a generated one, is not found by default.",
    "A session belongs to a ticket by the task that started it, its title, its branch, its first message, or the tasks it delegated and the pull requests it linked. A session that delegated or linked work on several tickets, or fits tasks of several, is shared, and so is one tied to a ticket only by what it delegated or linked when it also linked a pull request of no listed ticket. A shared session is not split, and only a question or secret card that names one ticket counts for that ticket.",
    '"unknown" means the number was not found. "at least" means a part is missing or may be: no session of the ticket alone that changed files outside .scratch/ and tracker/, a shared session, a delegated task without a log or that could be another ticket\'s, an unreadable line in its sessions, a copied record, a left-out session file that may overlap the ticket, an incomplete pull request list, an unreadable pull request, a verdict that may be a task\'s result, or in the run log a run without its end line or without a result line, a spawn without a result, a result with a token count missing, or an unreadable line. Zero stops is written only when none of these applies to the source it comes from. Rounds are never written as zero.',
    'A number without "at least" means that none of the gaps above was found. It is not proof that nothing else happened: only delegated tasks, cards, typed messages, the usage of the sessions tied to the ticket, verdicts on its pull requests and run log lines are counted. A review run by a subagent inside a session adds no round unless its verdict is on the pull request, and work in a session not tied to the ticket, on another machine or with another provider is not seen.',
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
    `- records copied between sessions of different tickets or groups, added to none: ${plural(report.apart.copied.messages, "message")}, ${number(report.apart.copied.tokens)} tokens, ${plural(report.apart.copied.questions, "question")}, ${plural(report.apart.copied.secrets, "secret card")}, ${plural(report.apart.copied.replies, "reply", "replies")}`,
    `- delegated reviews that nothing ties to a ticket: ${report.apart.untiedReviews}`,
  );
  return lines.join("\n");
}
