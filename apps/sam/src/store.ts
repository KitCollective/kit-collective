/**
 * Sam's event store: one SQLite file (node:sqlite, no native dependency). Migrations are forward
 * only and counted in PRAGMA user_version, each applied in its own transaction, so opening a file
 * again applies nothing twice. processed_event holds every event id Sam has handled: recordEvent
 * inserts it unless it is there, so a repeated GitHub delivery or Slack click is handled once.
 * approval_id holds the opaque ids Sam issued for a merge button (sam-05): an id is spent with one
 * conditional update, so it can be used once, also across a restart.
 */
import { DatabaseSync } from "node:sqlite";
import type { Clock } from "./clock.js";

export type EventSource = "github" | "slack";

export interface EventSighting {
  id: string;
  source: EventSource;
  firstSeenAt: Date;
}

/** What Sam issued under one opaque approval id: the pull request and the head it was issued for. */
export interface ApprovalIdRecord {
  id: string;
  repo: string;
  number: number;
  headSha: string;
  issuedAt: Date;
  /** Set once the id has been spent; never cleared. */
  usedAt: Date | undefined;
}

export interface Store {
  /** True the first time the id is recorded, false for every repeat. */
  recordEvent(event: { id: string; source: EventSource }): boolean;
  firstSeen(id: string): EventSighting | undefined;
  /** Stores a new approval id as issued now and unused. Throws when the id exists already. */
  issueApprovalId(entry: { id: string; repo: string; number: number; headSha: string }): void;
  findApprovalId(id: string): ApprovalIdRecord | undefined;
  /** Spends the id: true for the one call that finds it unused, false for every later call. */
  useApprovalId(id: string): boolean;
  schemaVersion(): number;
  close(): void;
}

/** Index i holds the migration to schema version i + 1. Append only; never edit one that shipped. */
const MIGRATIONS: readonly string[] = [
  `CREATE TABLE processed_event (
     event_id TEXT PRIMARY KEY NOT NULL,
     source TEXT NOT NULL CHECK (source IN ('github', 'slack')),
     first_seen_at TEXT NOT NULL
   ) STRICT`,
  `CREATE TABLE approval_id (
     id TEXT PRIMARY KEY NOT NULL,
     repo TEXT NOT NULL,
     pr_number INTEGER NOT NULL,
     head_sha TEXT NOT NULL,
     issued_at TEXT NOT NULL,
     used_at TEXT
   ) STRICT`,
];

function readVersion(db: DatabaseSync): number {
  // SAFETY: PRAGMA user_version always returns one row with one integer column of that name.
  const row = db.prepare("PRAGMA user_version").get() as { user_version: number };
  return row.user_version;
}

/** One migration per transaction; the version is read under the write lock, so two processes
 * opening the same file never apply a migration twice. */
function migrate(db: DatabaseSync): void {
  for (;;) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const version = readVersion(db);
      if (version > MIGRATIONS.length) {
        throw new Error(
          `event store schema version ${version} is newer than this Sam knows (${MIGRATIONS.length})`,
        );
      }
      const migration = MIGRATIONS[version];
      if (migration === undefined) {
        db.exec("COMMIT");
        return;
      }
      db.exec(migration);
      db.exec(`PRAGMA user_version = ${version + 1}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

export function openStore(path: string, clock: Clock): Store {
  const db = new DatabaseSync(path);
  try {
    migrate(db);
  } catch (error) {
    db.close();
    throw error;
  }
  const insert = db.prepare(
    `INSERT INTO processed_event (event_id, source, first_seen_at) VALUES (?, ?, ?)
     ON CONFLICT (event_id) DO NOTHING`,
  );
  const select = db.prepare(
    "SELECT event_id, source, first_seen_at FROM processed_event WHERE event_id = ?",
  );
  const issue = db.prepare(
    "INSERT INTO approval_id (id, repo, pr_number, head_sha, issued_at) VALUES (?, ?, ?, ?, ?)",
  );
  const findId = db.prepare(
    "SELECT id, repo, pr_number, head_sha, issued_at, used_at FROM approval_id WHERE id = ?",
  );
  const spend = db.prepare("UPDATE approval_id SET used_at = ? WHERE id = ? AND used_at IS NULL");

  return {
    recordEvent: ({ id, source }) =>
      insert.run(id, source, clock.now().toISOString()).changes === 1,
    firstSeen: (id) => {
      // SAFETY: the query names these three columns; the STRICT table and its CHECK hold the types.
      const row = select.get(id) as
        | { event_id: string; source: EventSource; first_seen_at: string }
        | undefined;
      return row
        ? { id: row.event_id, source: row.source, firstSeenAt: new Date(row.first_seen_at) }
        : undefined;
    },
    issueApprovalId: ({ id, repo, number, headSha }) => {
      issue.run(id, repo, number, headSha, clock.now().toISOString());
    },
    findApprovalId: (id) => {
      // SAFETY: the query names these columns; the STRICT table holds their types.
      const row = findId.get(id) as
        | {
            id: string;
            repo: string;
            pr_number: number;
            head_sha: string;
            issued_at: string;
            used_at: string | null;
          }
        | undefined;
      return row
        ? {
            id: row.id,
            repo: row.repo,
            number: row.pr_number,
            headSha: row.head_sha,
            issuedAt: new Date(row.issued_at),
            usedAt: row.used_at === null ? undefined : new Date(row.used_at),
          }
        : undefined;
    },
    useApprovalId: (id) => spend.run(clock.now().toISOString(), id).changes === 1,
    schemaVersion: () => readVersion(db),
    close: () => db.close(),
  };
}
