import path from "node:path";
import { fileURLToPath } from "node:url";
import { HONOUR_SUBJECT_TYPES, PREFERRED_FOOT } from "@kit/domain";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "../src/migrate.js";
import { resolveKitDbTestDatabaseUrl } from "./test-database-url.js";

const migrationsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), "../migrations");

const DATABASE_URL = resolveKitDbTestDatabaseUrl();

const IDENTITY_TABLES = [
  "country",
  "league",
  "club",
  "national_team",
  "player",
  "manufacturer",
] as const;

async function prepareDatabase() {
  await resetDatabase(DATABASE_URL, migrationsFolder);
}

describe("stamdata schema", () => {
  let pool: Pool;

  beforeAll(async () => {
    await prepareDatabase();
    pool = new Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.end();
  });

  it("creates all stamdata and user tables", async () => {
    const { rows } = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const tables = rows.map((r) => r.tablename);
    expect(tables).toEqual(
      expect.arrayContaining([
        "country",
        "league",
        "club",
        "national_team",
        "season",
        "team_season",
        "player",
        "player_club_season",
        "player_nationality",
        "manufacturer",
        "kit",
        "kit_photo",
        "honour",
        "player_jersey_number",
        "player_photo",
        "catalog_mark",
        "catalog_label",
        "external_id",
        "patch",
        "user_jersey_patch",
        "user",
        "moderation_block",
        "moderation_report",
      ]),
    );
  });

  it("message_kind includes system, with a fixed system_reason", async () => {
    const kinds = await pool.query<{ value: string }>(
      `SELECT unnest(enum_range(NULL::message_kind)) AS value`,
    );
    expect(kinds.rows.map((row) => row.value)).toEqual(["text", "image", "bid", "system"]);
    const reasons = await pool.query<{ value: string }>(
      `SELECT unnest(enum_range(NULL::system_reason)) AS value`,
    );
    expect(reasons.rows.map((row) => row.value)).toEqual(["bid_accepted", "jersey_gone"]);
  });

  it("kit_type includes fourth", async () => {
    const { rows } = await pool.query<{ value: string }>(
      `SELECT unnest(enum_range(NULL::kit_type)) AS value`,
    );
    expect(rows.map((row) => row.value)).toEqual(
      expect.arrayContaining(["home", "away", "third", "fourth", "gk", "special"]),
    );
  });

  it("identity tables have no name column", async () => {
    for (const table of IDENTITY_TABLES) {
      const { rows } = await pool.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1 AND column_name = 'name'`,
        [table],
      );
      expect(rows, `${table} should not have a name column`).toHaveLength(0);
    }
  });

  it("enforces one label per (entity, locale)", async () => {
    const country = await pool.query<{ id: string }>(
      `INSERT INTO country (iso3166) VALUES ('DK') RETURNING id`,
    );
    const entityId = country.rows[0]?.id;

    await pool.query(
      `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
       VALUES ('country', $1, 'da', 'label', 'Danmark')`,
      [entityId],
    );

    await expect(
      pool.query(
        `INSERT INTO catalog_label (entity_type, entity_id, locale, kind, text)
         VALUES ('country', $1, 'da', 'label', 'Denmark')`,
        [entityId],
      ),
    ).rejects.toThrow();
  });

  it("enforces ExternalId unique on (system, value)", async () => {
    const country = await pool.query<{ id: string }>(
      `INSERT INTO country (iso3166) VALUES ('SE') RETURNING id`,
    );
    const entityId = country.rows[0]?.id;

    await pool.query(
      `INSERT INTO external_id (entity_type, entity_id, system, value)
       VALUES ('country', $1, 'wikidata', 'Q211')`,
      [entityId],
    );

    await expect(
      pool.query(
        `INSERT INTO external_id (entity_type, entity_id, system, value)
         VALUES ('country', $1, 'wikidata', 'Q211')`,
        [entityId],
      ),
    ).rejects.toThrow();
  });

  it("enforces User email unique", async () => {
    await pool.query(
      `INSERT INTO "user" (email, password_hash, handle) VALUES ('a@example.com', 'hash', 'user_a')`,
    );

    await expect(
      pool.query(
        `INSERT INTO "user" (email, password_hash, handle) VALUES ('a@example.com', 'hash2', 'user_a2')`,
      ),
    ).rejects.toThrow();
  });

  it("enforces User handle unique", async () => {
    await pool.query(
      `INSERT INTO "user" (email, password_hash, handle) VALUES ('b@example.com', 'hash', 'shared_handle')`,
    );

    await expect(
      pool.query(
        `INSERT INTO "user" (email, password_hash, handle) VALUES ('c@example.com', 'hash2', 'shared_handle')`,
      ),
    ).rejects.toThrow();
  });

  it("stores optional country_id on user", async () => {
    const country = await pool.query<{ id: string }>(
      `INSERT INTO country (iso3166) VALUES ('DK') RETURNING id`,
    );
    const countryId = country.rows[0]?.id;

    const inserted = await pool.query<{ country_id: string | null }>(
      `INSERT INTO "user" (email, password_hash, handle, country_id)
       VALUES ('loc@example.com', 'hash', 'loc_user', $1)
       RETURNING country_id`,
      [countryId],
    );

    expect(inserted.rows[0]?.country_id).toBe(countryId);
  });

  it("exports preferred foot and honour subject types from @kit/domain", () => {
    expect(PREFERRED_FOOT).toEqual(["left", "right", "both"]);
    expect(HONOUR_SUBJECT_TYPES).toEqual(["club", "national_team", "player"]);
  });

  it("adds kit colour columns", async () => {
    const columns = await columnNames(pool, "kit");
    expect(columns).toEqual(
      expect.arrayContaining([
        "primary_color_hex",
        "secondary_color_hex",
        "sponsor_name",
        "design",
        "color_names",
        "competition",
        "released_on",
        "description",
        "variant",
      ]),
    );
  });

  it("adds club rich-grain fact columns", async () => {
    const columns = await columnNames(pool, "club");
    expect(columns).toEqual(
      expect.arrayContaining([
        "founded_on",
        "stadium_name",
        "stadium_capacity",
        "primary_color_hex",
        "secondary_color_hex",
        "website_url",
      ]),
    );
  });

  it("adds ISO and football codes on country", async () => {
    const columns = await columnNames(pool, "country");
    expect(columns).toEqual(
      expect.arrayContaining([
        "iso3166",
        "iso3166_alpha3",
        "iso3166_numeric",
        "iso3166_reserved",
        "fifa",
        "ioc",
      ]),
    );
  });

  it("adds player body columns", async () => {
    const columns = await columnNames(pool, "player");
    expect(columns).toEqual(
      expect.arrayContaining([
        "date_of_birth",
        "height_cm",
        "preferred_foot",
        "primary_country_id",
        "place_of_birth",
      ]),
    );
  });

  it("adds player_club_season.position", async () => {
    const columns = await columnNames(pool, "player_club_season");
    expect(columns).toContain("position");
  });

  it("creates national_team_season and player_national_team_season tables", async () => {
    const { rows } = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public'
         AND tablename IN ('national_team_season', 'player_national_team_season')
       ORDER BY tablename`,
    );
    expect(rows.map((r) => r.tablename)).toEqual([
      "national_team_season",
      "player_national_team_season",
    ]);
  });

  it("adds national_team fact columns", async () => {
    const columns = await columnNames(pool, "national_team");
    expect(columns).toEqual(expect.arrayContaining(["founded_on", "confederation"]));
  });

  it("adds player_national_team_season squad and call-up columns", async () => {
    const columns = await columnNames(pool, "player_national_team_season");
    expect(columns).toEqual(
      expect.arrayContaining(["squad_number", "position", "call_up_club_id"]),
    );
  });

  it("keeps every citizenship on player_nationality, ordered, one row per country", async () => {
    const country = await pool.query<{ id: string; iso3166: string }>(
      `INSERT INTO country (iso3166) VALUES ('DE'), ('TR') RETURNING id, iso3166`,
    );
    const countryIdByIso = new Map(country.rows.map((row) => [row.iso3166, row.id]));
    const player = await pool.query<{ id: string }>(
      `INSERT INTO player (primary_country_id) VALUES ($1) RETURNING id`,
      [countryIdByIso.get("DE")],
    );
    const playerId = player.rows[0]?.id;
    expect(playerId).toBeTruthy();

    await pool.query(
      `INSERT INTO player_nationality (player_id, country_id, sort_order)
       VALUES ($1, $2, 0), ($1, $3, 1)`,
      [playerId, countryIdByIso.get("DE"), countryIdByIso.get("TR")],
    );

    const stored = await pool.query<{ iso3166: string; sort_order: number }>(
      `SELECT c.iso3166, pn.sort_order
       FROM player_nationality pn
       JOIN country c ON c.id = pn.country_id
       WHERE pn.player_id = $1
       ORDER BY pn.sort_order`,
      [playerId],
    );
    expect(stored.rows).toEqual([
      { iso3166: "DE", sort_order: 0 },
      { iso3166: "TR", sort_order: 1 },
    ]);

    await expect(
      pool.query(
        `INSERT INTO player_nationality (player_id, country_id, sort_order) VALUES ($1, $2, 5)`,
        [playerId, countryIdByIso.get("TR")],
      ),
    ).rejects.toThrow();
  });

  it("defaults player_nationality.sort_order to the primary slot", async () => {
    const country = await pool.query<{ id: string }>(
      `INSERT INTO country (iso3166) VALUES ('PT') RETURNING id`,
    );
    const player = await pool.query<{ id: string }>(
      `INSERT INTO player DEFAULT VALUES RETURNING id`,
    );

    const inserted = await pool.query<{ sort_order: number }>(
      `INSERT INTO player_nationality (player_id, country_id)
       VALUES ($1, $2)
       RETURNING sort_order`,
      [player.rows[0]?.id, country.rows[0]?.id],
    );

    expect(inserted.rows[0]?.sort_order).toBe(0);
  });

  it("creates honour, player_jersey_number, and player_photo tables", async () => {
    const { rows } = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public'
         AND tablename IN ('honour', 'player_jersey_number', 'player_photo')
       ORDER BY tablename`,
    );
    expect(rows.map((r) => r.tablename)).toEqual([
      "honour",
      "player_jersey_number",
      "player_photo",
    ]);
  });

  it("keeps a jersey history row for a side that is not seeded, and rejects a repeat of it", async () => {
    const player = await pool.query<{ id: string }>(
      `INSERT INTO player DEFAULT VALUES RETURNING id`,
    );
    const playerId = player.rows[0]?.id;
    expect(playerId).toBeTruthy();

    const insertUnseededSide = () =>
      pool.query(
        `INSERT INTO player_jersey_number
           (player_id, season_label, side_external_id, side_name, squad_number)
         VALUES ($1, '2003/04', '699', 'Helsingborgs IF', 11)`,
        [playerId],
      );

    await insertUnseededSide();
    // Vendor identity is the discriminator when both FKs are null, so the repeat conflicts.
    await expect(insertUnseededSide()).rejects.toThrow();

    // Same season and number, different side: a mid-season transfer, not a duplicate.
    await pool.query(
      `INSERT INTO player_jersey_number
         (player_id, season_label, side_external_id, side_name, squad_number)
       VALUES ($1, '2003/04', '678', 'Aarhus GF', 11)`,
      [playerId],
    );

    // Same season and side, different number: a national side listing two caps numbers.
    await pool.query(
      `INSERT INTO player_jersey_number
         (player_id, season_label, side_external_id, side_name, squad_number)
       VALUES ($1, '2003/04', '678', 'Aarhus GF', 23)`,
      [playerId],
    );

    const { rows } = await pool.query<{ n: string }>(
      `SELECT count(*) AS n FROM player_jersey_number WHERE player_id = $1`,
      [playerId],
    );
    expect(Number(rows[0]?.n)).toBe(3);
  });

  it("rejects duplicate honour rows for the same subject, season label, and title", async () => {
    const country = await pool.query<{ id: string }>(
      `INSERT INTO country (iso3166) VALUES ('NO') RETURNING id`,
    );
    const countryId = country.rows[0]?.id;
    expect(countryId).toBeTruthy();
    const club = await pool.query<{ id: string }>(
      `INSERT INTO club (country_id) VALUES ($1) RETURNING id`,
      [countryId],
    );
    const subjectId = club.rows[0]?.id;
    expect(subjectId).toBeTruthy();

    await pool.query(
      `INSERT INTO honour (subject_type, subject_id, season_label, title)
       VALUES ('club', $1, '2010/11', 'Danish champion')`,
      [subjectId],
    );

    await expect(
      pool.query(
        `INSERT INTO honour (subject_type, subject_id, season_label, title)
         VALUES ('club', $1, '2010/11', 'Danish champion')`,
        [subjectId],
      ),
    ).rejects.toThrow();

    await pool.query(
      `INSERT INTO honour (subject_type, subject_id, season_label, title)
       VALUES ('club', $1, NULL, 'Danish Superliga')`,
      [subjectId],
    );

    await expect(
      pool.query(
        `INSERT INTO honour (subject_type, subject_id, season_label, title)
         VALUES ('club', $1, NULL, 'Danish Superliga')`,
        [subjectId],
      ),
    ).rejects.toThrow();
  });

  it("has the photo role values of the four sides, other and the three close-ups", async () => {
    const { rows: enumRows } = await pool.query<{ enumlabel: string }>(
      `SELECT e.enumlabel
       FROM pg_enum e
       JOIN pg_type t ON e.enumtypid = t.oid
       WHERE t.typname = 'photo_role'
       ORDER BY e.enumsortorder`,
    );
    expect(enumRows.map((row) => row.enumlabel)).toEqual([
      "front",
      "back",
      "left",
      "right",
      "other",
      "signature",
      "neck_label",
      "badge",
    ]);

    const { rows: indexRows } = await pool.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = 'public'
         AND tablename = 'user_jersey_photo'
         AND indexname = 'user_jersey_photo_universal_role_unique'`,
    );
    expect(indexRows).toHaveLength(1);
  });

  it("defaults player_photo rights to unresolved and visibility to admin_only", async () => {
    const player = await pool.query<{ id: string }>(
      `INSERT INTO player DEFAULT VALUES RETURNING id`,
    );
    const playerId = player.rows[0]?.id;
    expect(playerId).toBeTruthy();

    const inserted = await pool.query<{ rights: string; visibility: string }>(
      `INSERT INTO player_photo (player_id, object_key)
       VALUES ($1, 'players/portrait.jpg')
       RETURNING rights, visibility`,
      [playerId],
    );

    expect(inserted.rows[0]).toEqual({
      rights: "unresolved",
      visibility: "admin_only",
    });
  });

  it("defaults catalog_mark rights to unresolved and visibility to admin_only", async () => {
    const inserted = await pool.query<{ rights: string; visibility: string }>(
      `INSERT INTO catalog_mark (entity_type, entity_id, object_key)
       VALUES ('club', gen_random_uuid(), 'club/190/crest')
       RETURNING rights, visibility`,
    );

    expect(inserted.rows[0]).toEqual({
      rights: "unresolved",
      visibility: "admin_only",
    });
  });
});

async function columnNames(pool: Pool, table: string): Promise<string[]> {
  const { rows } = await pool.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );
  return rows.map((r) => r.column_name);
}
