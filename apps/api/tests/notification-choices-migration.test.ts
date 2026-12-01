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

describe("Notification choices migration", () => {
  const { pool } = createDb(DATABASE_URL);
  let folderBefore: string;

  /** The old switches of one Collector, as the old notification page left them. */
  const collector = (handle: string, changed: string) =>
    pool
      .query(`INSERT INTO "user" (email, password_hash, handle) VALUES ($1, 'hash', $2)`, [
        `${handle}@example.com`,
        handle,
      ])
      .then(() =>
        changed
          ? pool.query(`UPDATE "user" SET ${changed} WHERE handle = $1`, [handle])
          : undefined,
      );

  const stored = async (handle: string) =>
    (
      await pool.query(
        `SELECT p.email_bids_and_messages AS bids, p.email_messages AS messages,
           p.email_wish_matches AS wishes, p.email_news AS news, p.push_bids, p.push_messages,
           p.push_wish_matches, p.push_favorite_opened
         FROM notification_preference p JOIN "user" u ON u.id = p.user_id WHERE u.handle = $1`,
        [handle],
      )
    ).rows[0];

  const allOn = {
    bids: true,
    messages: true,
    wishes: true,
    news: false,
    push_bids: true,
    push_messages: true,
    push_wish_matches: true,
    push_favorite_opened: true,
  };

  beforeAll(async () => {
    folderBefore = migrationsBefore("0065_notification_choices");
    await resetDatabase(DATABASE_URL, folderBefore);
    await collector("untouched", "");
    await collector("news", "email_news = true");
    await collector("quiet-mail", "email_high_priority = false");
    await collector("quiet-push", "push_high_priority = false");
    await collector("no-favorites", "privacy_favorite_notifications = false");
    await collector("had-row", "email_high_priority = true");
    await pool.query(
      `INSERT INTO notification_preference (user_id, email_bids_and_messages, email_messages,
         email_wish_matches, email_news, push_bids, push_messages, push_wish_matches)
       SELECT id, false, true, true, false, true, false, true FROM "user" WHERE handle = 'had-row'`,
    );
    await migrate(DATABASE_URL, migrationsFolder);
  });

  afterAll(async () => {
    rmSync(folderBefore, { recursive: true, force: true });
    await pool.end();
  });

  it("leaves a Collector who changed nothing without a row, so the defaults apply", async () => {
    expect(await stored("untouched")).toBeUndefined();
  });

  it("keeps news opted in", async () => {
    expect(await stored("news")).toEqual({ ...allOn, news: true });
  });

  it("keeps e-mail or push that was turned down off in that channel only", async () => {
    expect(await stored("quiet-mail")).toEqual({
      ...allOn,
      bids: false,
      messages: false,
      wishes: false,
    });
    expect(await stored("quiet-push")).toEqual({
      ...allOn,
      push_bids: false,
      push_messages: false,
      push_wish_matches: false,
    });
  });

  it("moves the favourite flag to the new push switch", async () => {
    expect(await stored("no-favorites")).toEqual({ ...allOn, push_favorite_opened: false });
  });

  it("keeps the switches of a stored row", async () => {
    expect(await stored("had-row")).toEqual({ ...allOn, bids: false, push_messages: false });
  });

  it("changes nothing when it runs again", async () => {
    await pool.query(
      `UPDATE notification_preference SET push_favorite_opened = true
       FROM "user" u WHERE u.id = user_id AND u.handle = 'no-favorites'`,
    );
    const sql = readFileSync(path.join(migrationsFolder, "0065_notification_choices.sql"), "utf8");

    await pool.query(sql);

    expect(await stored("no-favorites")).toEqual(allOn);
  });
});
