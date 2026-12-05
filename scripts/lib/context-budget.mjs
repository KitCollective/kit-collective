/**
 * How much governing text a ticket carries (harness-v2/01): the documents the instructions tell an
 * agent to read for a mobile UI ticket and for an API ticket, sized in estimated tokens, and what
 * this project's Claude Code session logs show sessions actually read of them.
 * Read-only. Prints numbers and repository paths only, never text from a session.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const METHOD = "characters / 4, rounded up (four characters per token; no tokenizer)";

/** The design lock sections a mobile UI ticket needs before it names a component or pattern. */
export const UI_LOCK_SECTIONS = [
  "Revision 2026-11-28: Trøjerummet (mobile)",
  "Goals",
  "Principles",
  "Scope",
  "Foundations",
  "Tokens",
  "Design–code alignment",
  "Using this file",
];

const SESSION_START = [
  { path: "AGENTS.md", why: "loaded at every session start (project instructions)" },
  { path: "factory.config.json", why: "AGENTS.md: read before writing code" },
  { path: "WORKFLOW.md", why: "AGENTS.md: read before writing code" },
];

const ENGINEER = [
  { path: ".agents/skills/engineer/SKILL.md", why: "/engineer starts the ticket" },
  { path: ".agents/specialists/engineer.md", why: "engineer step 1: read in full" },
  { path: ".agents/skills/build/SKILL.md", why: "engineer preloads build" },
  { path: ".agents/skills/verify/SKILL.md", why: "engineer preloads verify" },
  { path: ".agents/skills/verify/AREAS.md", why: "verify Reads" },
  { path: ".agents/skills/verify/PROOF.md", why: "verify Reads" },
  { path: ".agents/skills/tdd/SKILL.md", why: "engineer Build phase: tdd" },
  { path: ".agents/skills/tdd/tests.md", why: "tdd: see tests.md" },
  { path: ".agents/skills/tdd/mocking.md", why: "tdd: see mocking.md" },
  { path: "CONTEXT.md", why: "tdd: read CONTEXT.md for domain language" },
];

/** @typedef {{ path: string, why: string, sections?: string[] }} Doc */
/** @type {{ id: string, title: string, documents: Doc[] }[]} */
export const CASES = [
  {
    id: "ui",
    title: "Mobile UI ticket",
    documents: [
      ...SESSION_START,
      ...ENGINEER,
      { path: ".agents/specialists/frontend.md", why: "tdd spawns the Frontend Role for UI" },
      {
        path: ".agents/skills/area-design-system/SKILL.md",
        why: "Frontend loads design-system first",
      },
      { path: ".agents/skills/area-expo/SKILL.md", why: "Frontend loads Expo for apps/mobile" },
      { path: ".agents/skills/expo/expo-overview/SKILL.md", why: "area-expo: overview first" },
      {
        path: "docs/design-system.md",
        why: "build Reads it when UI changes; Frontend loads it",
        sections: UI_LOCK_SECTIONS,
      },
    ],
  },
  {
    id: "api",
    title: "API ticket",
    documents: [
      ...SESSION_START,
      ...ENGINEER,
      { path: ".agents/specialists/backend.md", why: "tdd spawns the Backend Role for /v1" },
      { path: ".agents/skills/area-nest/SKILL.md", why: "Backend loads Nest for HTTP/auth" },
      {
        path: ".scratch/Architecture/tech-stack.md",
        why: "build Reads it when Nest /v1 or auth changes",
      },
      { path: ".scratch/Architecture/data-model.md", why: "Backend reads it for schema work" },
    ],
  },
];

/** @param {string} text */
export function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

/**
 * The text before the first level-two heading plus each named level-two section.
 * @param {string} markdown
 * @param {string[]} headings
 */
export function extractSections(markdown, headings) {
  const parts = markdown.split(/^(?=## )/m);
  const wanted = new Set(headings);
  return parts
    .filter((part, i) => {
      if (i === 0 && !part.startsWith("## ")) return true;
      return wanted.has(part.split("\n", 1)[0].slice(3).trim());
    })
    .join("");
}

/**
 * @param {string} root
 * @param {typeof CASES} cases
 */
export function measureCases(root, cases = CASES) {
  return cases.map((c) => {
    const rows = c.documents.map((doc) => {
      const file = join(root, doc.path);
      if (!existsSync(file)) return { ...doc, missing: true, tokens: 0 };
      const text = readFileSync(file, "utf8");
      const row = { ...doc, missing: false, tokens: estimateTokens(text) };
      if (doc.sections) row.sectionTokens = estimateTokens(extractSections(text, doc.sections));
      return row;
    });
    const total = rows.reduce((sum, row) => sum + row.tokens, 0);
    const totalWithSections = rows.reduce((sum, row) => sum + (row.sectionTokens ?? row.tokens), 0);
    return { ...c, rows, total, totalWithSections };
  });
}

/**
 * Claude Code keeps one folder per working directory, named by the path with separators as `-`.
 * This project's folders are its checkout (`…-<project>`), folders inside it (`…-<project>--…`) and
 * its worktrees (`…-worktrees-<project>-…`).
 * @param {string} folder
 * @param {string} project
 */
function isProjectFolder(folder, project) {
  return (
    folder.endsWith(`-${project}`) ||
    folder.includes(`-${project}--`) ||
    folder.includes(`-worktrees-${project}-`)
  );
}

/**
 * @param {string} projectsDir
 * @param {string} project
 * @returns {string[]}
 */
export function findSessionLogs(projectsDir, project) {
  if (!existsSync(projectsDir)) return [];
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".jsonl")) files.push(path);
    }
  };
  for (const folder of readdirSync(projectsDir)) {
    const path = join(projectsDir, folder);
    if (isProjectFolder(folder, project) && statSync(path).isDirectory()) walk(path);
  }
  return files;
}

const slash = (path) => path.replaceAll("\\", "/");
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** @param {unknown} content */
function resultLength(content) {
  if (typeof content === "string") return content.length;
  if (Array.isArray(content)) {
    return content.reduce(
      (n, part) => n + (typeof part?.text === "string" ? part.text.length : 0),
      0,
    );
  }
  return 0;
}

/**
 * The documents one tool call names: a file path relative to the session's directory, or a
 * repository path inside a shell command, or the SKILL.md a Skill call loads.
 * @param {{ name: string, input: Record<string, unknown> }} use
 * @param {string} cwd
 * @param {string[]} docs
 */
function documentsNamed(use, cwd, docs) {
  const input = use.input ?? {};
  if (use.name === "Skill" && typeof input.skill === "string") {
    const path = `.agents/skills/${input.skill}/SKILL.md`;
    return docs.includes(path) ? [path] : [];
  }
  const root = `${slash(cwd)}/`.toLowerCase();
  const filePath = input.file_path ?? input.path;
  if (typeof filePath === "string") {
    const rel = slash(filePath).toLowerCase().replace(root, "");
    return docs.filter((doc) => rel === doc.toLowerCase());
  }
  if (typeof input.command === "string") {
    const unixRoot = root.replace(/^(\w):/, "/$1");
    const command = [root, unixRoot].reduce(
      (text, prefix) => text.replace(new RegExp(escapeRegExp(prefix), "gi"), ""),
      slash(input.command),
    );
    return docs.filter((doc) =>
      new RegExp(`(^|[\\s"'=(:])(\\./)?${escapeRegExp(doc)}($|[\\s"')|;:>])`, "i").test(command),
    );
  }
  return [];
}

/** @param {string} filePath @param {string} cwd */
function editedArea(filePath, cwd) {
  const rel = slash(filePath)
    .toLowerCase()
    .replace(`${slash(cwd)}/`.toLowerCase(), "");
  if (rel.startsWith("apps/mobile/")) return "ui";
  if (rel.startsWith("apps/api/")) return "api";
  return undefined;
}

/**
 * Per session: characters of tool output from calls that named each document (a call that names
 * several splits its output evenly), and which areas it edited. A Skill call counts the file size.
 * @param {string[]} files
 * @param {string[]} docs
 * @param {(path: string) => number} [skillSize]
 */
export function readSessions(files, docs, skillSize = () => 0) {
  /** @type {Map<string, { id: string, chars: Record<string, number>, areas: Set<string> }>} */
  const sessions = new Map();
  /** @type {Map<string, { session: string, docs: string[] }>} */
  const pending = new Map();
  const seen = new Set();
  const session = (id) => {
    if (!sessions.has(id)) sessions.set(id, { id, chars: {}, areas: new Set() });
    return sessions.get(id);
  };
  const add = (s, doc, n) => {
    s.chars[doc] = (s.chars[doc] ?? 0) + n;
  };
  for (const file of files) {
    for (const raw of readFileSync(file, "utf8").split("\n")) {
      if (!raw.trim()) continue;
      let entry;
      try {
        entry = JSON.parse(raw);
      } catch {
        continue;
      }
      const content = entry?.message?.content;
      if (!entry.sessionId || !Array.isArray(content)) continue;
      const s = session(entry.sessionId);
      for (const block of content) {
        if (block?.type === "tool_use" && !seen.has(block.id)) {
          seen.add(block.id);
          const cwd = entry.cwd ?? "";
          const named = documentsNamed(block, cwd, docs);
          if (block.name === "Skill") for (const doc of named) add(s, doc, skillSize(doc));
          else if (named.length) pending.set(block.id, { session: s.id, docs: named });
          const target = block.input?.file_path;
          if (["Edit", "Write", "MultiEdit"].includes(block.name) && typeof target === "string") {
            const area = editedArea(target, cwd);
            if (area) s.areas.add(area);
          }
        } else if (block?.type === "tool_result" && pending.has(block.tool_use_id)) {
          const { session: id, docs: named } = pending.get(block.tool_use_id);
          pending.delete(block.tool_use_id);
          const share = Math.round(resultLength(block.content) / named.length);
          for (const doc of named) add(session(id), doc, share);
        }
      }
    }
  }
  return [...sessions.values()];
}

/**
 * @param {ReturnType<typeof readSessions>} sessions
 * @param {string[]} docs
 */
function readStats(sessions, docs) {
  const charsOf = (s) => docs.reduce((sum, doc) => sum + (s.chars[doc] ?? 0), 0);
  const reading = sessions.filter((s) => charsOf(s) > 0);
  const tokens = reading.map((s) => Math.ceil(charsOf(s) / 4));
  tokens.sort((a, b) => a - b);
  const median = tokens.length ? tokens[Math.floor((tokens.length - 1) / 2)] : 0;
  return { sessions: reading.length, median, max: tokens.at(-1) ?? 0 };
}

const n = (value) => value.toLocaleString("en-US");

/**
 * @param {{ cases: ReturnType<typeof measureCases>, sessions: ReturnType<typeof readSessions>, logFiles: number, logsDir: string, machines?: number }} report
 */
export function formatReport({ cases, sessions, logFiles, logsDir, machines = 1 }) {
  const out = [];
  out.push("# Context budget", "");
  out.push(`Estimating method: ${METHOD}.`, "");
  out.push(
    "Counted set: instructions loaded at every session start (AGENTS.md and the two files it says to read first),",
    "the files the engineer, build, verify and tdd skills and the case's Role and area skills say to read,",
    "and for the design lock both the whole file and only the sections the case needs",
    `(${UI_LOCK_SECTIONS.join("; ")}; plus the text before the first section).`,
    "Not counted: the ticket and its spec (the work itself), the skill list the harness shows, component",
    "and pattern sections a ticket names (they vary by ticket), and documents only pointed at with “See”.",
    "",
  );
  for (const c of cases) {
    out.push(`## ${c.title}`, "", "| Document | Why loaded | Tokens |", "| --- | --- | ---: |");
    for (const row of c.rows) {
      const size = row.missing
        ? "missing"
        : row.sectionTokens === undefined
          ? n(row.tokens)
          : `${n(row.tokens)} whole / ${n(row.sectionTokens)} sections`;
      out.push(`| \`${row.path}\` | ${row.why} | ${size} |`);
    }
    out.push(`| **Total** | whole files | **${n(c.total)}** |`);
    if (c.totalWithSections !== c.total) {
      out.push(`| **Total** | design lock by section | **${n(c.totalWithSections)}** |`);
    }
    out.push("");
  }
  out.push("## What sessions actually read", "");
  if (logFiles === 0 || sessions.length === 0) {
    out.push(`No session logs found for this project under ${logsDir}. Nothing measured.`, "");
    return out.join("\n");
  }
  out.push(
    `Source: Claude Code session logs on ${machines === 1 ? "this machine" : `${machines} machines`} (${n(logFiles)} files, subagents included in their session).`,
    "Read = tool output from calls that named the document (Read, Grep, shell); a Skill call counts the file.",
    "A session is a UI session when it edited apps/mobile, an API session when it edited apps/api.",
    "",
  );
  const groups = [
    ["All sessions", sessions],
    ["UI sessions", sessions.filter((s) => s.areas.has("ui"))],
    ["API sessions", sessions.filter((s) => s.areas.has("api"))],
  ];
  const docs = [...new Set(cases.flatMap((c) => c.rows.map((row) => row.path)))];
  for (const [title, group] of groups) {
    out.push(`### ${title}`, "", `Sessions counted: ${group.length}`, "");
    if (group.length === 0) {
      out.push("None in the logs.", "");
      continue;
    }
    out.push(
      "| Document | Sessions that read it | Median tokens read | Most read |",
      "| --- | ---: | ---: | ---: |",
    );
    for (const doc of docs) {
      const stats = readStats(group, [doc]);
      if (stats.sessions === 0) continue;
      out.push(`| \`${doc}\` | ${stats.sessions} | ${n(stats.median)} | ${n(stats.max)} |`);
    }
    const all = readStats(group, docs);
    out.push(
      `| **All of them together** | ${all.sessions} | ${n(all.median)} | ${n(all.max)} |`,
      "",
    );
  }
  return out.join("\n");
}
