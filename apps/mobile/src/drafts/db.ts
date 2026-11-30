import { openDatabaseSync } from "expo-sqlite";

export const draftDb = openDatabaseSync("kit_drafts.db");

draftDb.execSync(`
  CREATE TABLE IF NOT EXISTS jersey_draft (
    id TEXT PRIMARY KEY NOT NULL,
    club_id TEXT,
    club_label TEXT,
    season_id TEXT,
    kit_type TEXT NOT NULL DEFAULT 'home',
    size TEXT NOT NULL DEFAULT 'm',
    condition TEXT NOT NULL DEFAULT '7',
    active_role TEXT,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS jersey_draft_photo (
    draft_id TEXT NOT NULL,
    role TEXT NOT NULL,
    uri TEXT NOT NULL,
    source TEXT NOT NULL,
    PRIMARY KEY (draft_id, role),
    FOREIGN KEY (draft_id) REFERENCES jersey_draft(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS capture_session (
    id TEXT PRIMARY KEY NOT NULL,
    branch TEXT NOT NULL,
    active_draft_id TEXT NOT NULL,
    ordered_uris_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS capture_unbound_photo (
    session_id TEXT NOT NULL,
    uri TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    PRIMARY KEY (session_id, uri),
    FOREIGN KEY (session_id) REFERENCES capture_session(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS capture_session_draft (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL,
    club_id TEXT,
    club_label TEXT,
    season_id TEXT,
    kit_type TEXT,
    size TEXT,
    condition TEXT,
    kit_type_selected INTEGER NOT NULL DEFAULT 0,
    size_selected INTEGER NOT NULL DEFAULT 0,
    condition_selected INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (session_id) REFERENCES capture_session(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS capture_session_draft_photo (
    session_id TEXT NOT NULL,
    draft_id TEXT NOT NULL,
    uri TEXT NOT NULL,
    role TEXT,
    source TEXT NOT NULL DEFAULT 'gallery',
    PRIMARY KEY (draft_id, uri),
    FOREIGN KEY (draft_id) REFERENCES capture_session_draft(id) ON DELETE CASCADE,
    FOREIGN KEY (session_id) REFERENCES capture_session(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS app_kv (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
`);

function ensureColumn(table: string, column: string, definition: string): void {
  const columns = draftDb.getAllSync<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!columns.some((entry) => entry.name === column)) {
    draftDb.execSync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("capture_session_draft", "notes", "TEXT NOT NULL DEFAULT ''");
ensureColumn("capture_session_draft", "player_name", "TEXT NOT NULL DEFAULT ''");
ensureColumn("capture_session_draft", "player_id", "TEXT");
ensureColumn("capture_session_draft", "player_number", "TEXT NOT NULL DEFAULT ''");
ensureColumn("capture_session_draft", "season_label", "TEXT");
ensureColumn("capture_session_draft", "badge_enabled", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("capture_session_draft", "badge_id", "TEXT");
ensureColumn("capture_session_draft", "badge_label", "TEXT");
ensureColumn("capture_session_draft", "national_team_id", "TEXT");
ensureColumn("capture_session_draft", "national_team_label", "TEXT");
ensureColumn("capture_session_draft_photo", "source", "TEXT NOT NULL DEFAULT 'gallery'");
ensureColumn("capture_session_draft_photo", "label", "TEXT");
ensureColumn("capture_session_draft_photo", "photo_id", "TEXT");
ensureColumn("capture_unbound_photo", "photo_id", "TEXT");
ensureColumn("capture_session", "photo_id_by_uri_json", "TEXT");
ensureColumn("capture_session", "pending_grouping_json", "TEXT");
ensureColumn("capture_session", "grouping_design_gap", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("capture_session", "overview", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("capture_session", "parked_at", "INTEGER");
ensureColumn("capture_session", "grouping_settled_key", "TEXT");
ensureColumn("capture_session", "saved_drafts_json", "TEXT");
ensureColumn("capture_session", "sorting_condition", "INTEGER");
ensureColumn("capture_session", "grouping_job_json", "TEXT");
ensureColumn("capture_session_draft", "needs_check", "INTEGER NOT NULL DEFAULT 0");
ensureColumn("capture_session_draft", "identity_json", "TEXT");
ensureColumn("capture_session", "shared_size", "TEXT");
