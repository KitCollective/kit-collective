import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDb, migrate, resetDatabase } from "@kit/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const migrationsFolder = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

const DATABASE_URL =
  process.env.API_TEST_DATABASE_URL ?? "postgresql://kit:kit@localhost:5432/kit_api_test";

const MIGRATION_TAG = "0045_jersey_condition_scale";

const id = (suffix: string) => `00000000-0000-4000-8000-0000000000${suffix}`;

const OWNER = id("a1");
const CLUB = id("b1");
const SEASON = id("b3");
const WAS_NEW = id("d1");
const WAS_USED = id("d2");
const WAS_WORN = id("d3");

/** A copy of the migrations whose journal stops before the migration under test. */
function migrationsBefore(tag: string): string {
  const folder = mkdtempSync(path.join(os.tmpdir(), "kit-migrations-"));
  cpSync(migrationsFolder, folder, { recursive: true });
  const journalPath = path.join(folder, "meta/_journal.json");
  // SAFETY: the journal is this repo's own file; every entry carries its migration tag.
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
    entries: Array<{ tag: string }>;
  };
  journal.entries = journal.entries.filter((entry) => entry.tag < tag);
  writeFileSync(journalPath, JSON.stringify(journal));
  return folder;
}

describe("Condition 1–10 migration", () => {
  const { pool } = createDb(DATABASE_URL);
  let folderBefore: string;

  beforeAll(async () => {
    folderBefore = migrationsBefore(MIGRATION_TAG);
    await resetDatabase(DATABASE_URL, folderBefore);
    const country = await pool.query("SELECT id FROM country LIMIT 1");
    await pool.query(
      `INSERT INTO "user" (id, email, password_hash, handle) VALUES ($1, 'anna@example.com', 'hash', 'anna')`,
      [OWNER],
    );
    await pool.query("INSERT INTO club (id, country_id) VALUES ($1, $2)", [
      CLUB,
      country.rows[0].id,
    ]);
    await pool.query(
      `INSERT INTO season (id, label, starts_on, ends_on, calendar_kind)
        VALUES ($1, '2023/24', '2023-07-01', '2024-06-30', 'split_year')`,
      [SEASON],
    );
    await pool.query(
      `INSERT INTO user_jersey (id, user_id, club_id, season_id, type, size, condition) VALUES
        ($1, $4, $5, $6, 'home', 'm', 'new'),
        ($2, $4, $5, $6, 'away', 'l', 'used'),
        ($3, $4, $5, $6, 'third', 'xl', 'worn')`,
      [WAS_NEW, WAS_USED, WAS_WORN, OWNER, CLUB, SEASON],
    );
    await migrate(DATABASE_URL, migrationsFolder);
  });

  afterAll(async () => {
    await pool.end();
    rmSync(folderBefore, { recursive: true, force: true });
  });

  async function conditions() {
    const result = await pool.query("SELECT id, condition FROM user_jersey ORDER BY id");
    return result.rows;
  }

  const migrated = [
    { id: WAS_NEW, condition: 10 },
    { id: WAS_USED, condition: 7 },
    { id: WAS_WORN, condition: 4 },
  ];

  it("turns new into 10, used into 7 and worn into 4", async () => {
    expect(await conditions()).toEqual(migrated);
  });

  it("refuses a condition outside 1 to 10", async () => {
    for (const condition of [0, 11]) {
      await expect(
        pool.query("UPDATE user_jersey SET condition = $1 WHERE id = $2", [condition, WAS_NEW]),
      ).rejects.toThrow(/user_jersey_condition_range/);
    }
  });

  it("can run again without changing anything", async () => {
    const sql = readFileSync(path.join(migrationsFolder, `${MIGRATION_TAG}.sql`), "utf8");
    await pool.query(sql);
    expect(await conditions()).toEqual(migrated);
  });
});
