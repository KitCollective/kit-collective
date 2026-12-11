/**
 * Sam's event store: one SQLite file (node:sqlite, no native dependency). Migrations are forward
 * only and counted in PRAGMA user_version, each applied in its own transaction, so opening a file
 * again applies nothing twice. processed_event holds every event id Sam has handled: recordEvent
 * inserts it unless it is there, so a repeated GitHub delivery or Slack click is handled once.
 */
import { DatabaseSync } from "node:sqlite";
import type { Clock } from "./clock.js";

export type EventSource = "github" | "slack";

export interface EventSighting {
  id: string;
  source: EventSource;
  firstSeenAt: Date;
}

export interface Store {
  /** True the first time the id is recorded, false for every repeat. */
  recordEvent(event: { id: string; source: EventSource }): boolean;
  firstSeen(id: string): EventSighting | undefined;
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
    schemaVersion: () => readVersion(db),
    close: () => db.close(),
  };
}
