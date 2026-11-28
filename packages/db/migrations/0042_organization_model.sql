-- 0042_organization_model
-- Ny organisationsmodel (ADR-0068): en Organization er enten en klub eller et landshold og beholder
-- præcis samme UUID som den eksisterende club- eller national_team-række, så alle eksisterende
-- referencer (kit.club_id, user_jersey.club_id, catalog_label.entity_id ...) fortsat peger rigtigt.
-- Migrationen er additiv: ingen eksisterende kolonner eller rækker ændres eller slettes.
--
-- Nye tabeller:
--   organization, club_profile, national_team_profile  (organisation + profil pr. art)
--   canonical_season                                   (én sæson pr. label, uafhængig af liga)
--   competition, competition_season                    (liga/pokal/turnering pr. sæson)
--   organization_season                                (organisationen i en sæson; ejer kits)
--   team                                               (deltagelse: organisation i en konkurrencesæson)
--   external_ref                                       (eksterne ID'er for den nye model, fx FKA t1578)
-- Triggers holder organization/club_profile/national_team_profile og season.canonical_season_id
-- synkrone, når det gamle admin-flow opretter klubber, landshold eller sæsoner.
-- Sikker at køre igen: alle sætninger er beskyttede.
--
-- Down (omvendt rækkefølge; sletter kun nye objekter):
--   DROP TRIGGER IF EXISTS season_canonical_sync ON "season";
--   DROP TRIGGER IF EXISTS national_team_organization_sync ON "national_team";
--   DROP TRIGGER IF EXISTS club_organization_sync ON "club";
--   DROP FUNCTION IF EXISTS kc_season_canonical_sync();
--   DROP FUNCTION IF EXISTS kc_national_team_organization_sync();
--   DROP FUNCTION IF EXISTS kc_club_organization_sync();
--   ALTER TABLE "season" DROP COLUMN IF EXISTS "canonical_season_id";
--   DROP TABLE IF EXISTS "external_ref", "team", "organization_season", "competition_season",
--     "competition", "canonical_season", "national_team_profile", "club_profile", "organization";
--   DROP TYPE IF EXISTS "competition_kind"; DROP TYPE IF EXISTS "organization_kind";

DO $$ BEGIN
  CREATE TYPE "organization_kind" AS ENUM ('club', 'national_team');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "competition_kind" AS ENUM ('league', 'cup', 'continental_club', 'national_team_tournament', 'friendly');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organization" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kind" "organization_kind" NOT NULL,
  "country_id" uuid NOT NULL REFERENCES "public"."country"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organization_kind_idx" ON "organization" ("kind");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "club_profile" (
  "organization_id" uuid PRIMARY KEY NOT NULL REFERENCES "public"."organization"("id") ON DELETE cascade,
  "club_id" uuid NOT NULL REFERENCES "public"."club"("id"),
  "fka_team_slug" text,
  "fka_team_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "club_profile_same_uuid" CHECK ("organization_id" = "club_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "club_profile_club_unique" ON "club_profile" ("club_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "national_team_profile" (
  "organization_id" uuid PRIMARY KEY NOT NULL REFERENCES "public"."organization"("id") ON DELETE cascade,
  "national_team_id" uuid NOT NULL REFERENCES "public"."national_team"("id"),
  "fka_team_slug" text,
  "fka_team_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "national_team_profile_same_uuid" CHECK ("organization_id" = "national_team_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "national_team_profile_nt_unique" ON "national_team_profile" ("national_team_id");
--> statement-breakpoint
-- Udfyld organisationer fra de eksisterende klubber og landshold med samme UUID.
INSERT INTO "organization" ("id", "kind", "country_id", "created_at")
SELECT c."id", 'club', c."country_id", c."created_at" FROM "club" c
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "organization" ("id", "kind", "country_id", "created_at")
SELECT n."id", 'national_team', n."country_id", n."created_at" FROM "national_team" n
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "club_profile" ("organization_id", "club_id")
SELECT c."id", c."id" FROM "club" c
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "national_team_profile" ("organization_id", "national_team_id")
SELECT n."id", n."id" FROM "national_team" n
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Hold organization synkron, når det gamle flow opretter en klub eller et landshold.
CREATE OR REPLACE FUNCTION kc_club_organization_sync() RETURNS trigger AS $$
BEGIN
  INSERT INTO "organization" ("id", "kind", "country_id", "created_at")
  VALUES (NEW."id", 'club', NEW."country_id", NEW."created_at")
  ON CONFLICT ("id") DO NOTHING;
  INSERT INTO "club_profile" ("organization_id", "club_id") VALUES (NEW."id", NEW."id")
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS club_organization_sync ON "club";
--> statement-breakpoint
CREATE TRIGGER club_organization_sync AFTER INSERT ON "club"
  FOR EACH ROW EXECUTE FUNCTION kc_club_organization_sync();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION kc_national_team_organization_sync() RETURNS trigger AS $$
BEGIN
  INSERT INTO "organization" ("id", "kind", "country_id", "created_at")
  VALUES (NEW."id", 'national_team', NEW."country_id", NEW."created_at")
  ON CONFLICT ("id") DO NOTHING;
  INSERT INTO "national_team_profile" ("organization_id", "national_team_id") VALUES (NEW."id", NEW."id")
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS national_team_organization_sync ON "national_team";
--> statement-breakpoint
CREATE TRIGGER national_team_organization_sync AFTER INSERT ON "national_team"
  FOR EACH ROW EXECUTE FUNCTION kc_national_team_organization_sync();
--> statement-breakpoint
-- Kanonisk sæson: én række pr. label ("2010/11", "2010"). Den gamle season-tabel har én række pr.
-- liga og sæson og bliver stående; den får blot en pegepind til den kanoniske sæson.
CREATE TABLE IF NOT EXISTS "canonical_season" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "label" text NOT NULL,
  "starts_on" date NOT NULL,
  "ends_on" date NOT NULL,
  "calendar_kind" "calendar_kind" NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "canonical_season_label_format" CHECK ("label" ~ '^[0-9]{4}(/[0-9]{2})?$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "canonical_season_label_unique" ON "canonical_season" ("label");
--> statement-breakpoint
INSERT INTO "canonical_season" ("label", "starts_on", "ends_on", "calendar_kind")
SELECT s."label", min(s."starts_on"), max(s."ends_on"),
       CASE WHEN s."label" ~ '/' THEN 'split_year'::calendar_kind ELSE 'calendar'::calendar_kind END
FROM "season" s
WHERE s."label" ~ '^[0-9]{4}(/[0-9]{2})?$'
GROUP BY s."label"
ON CONFLICT ("label") DO NOTHING;
--> statement-breakpoint
-- Alle sæsoner, FKA dækker (1870-2030), oprettes kanonisk, så sitemap-matches kan pege på dem.
INSERT INTO "canonical_season" ("label", "starts_on", "ends_on", "calendar_kind")
SELECT y::text || '/' || lpad(((y + 1) % 100)::text, 2, '0'),
       make_date(y, 7, 1), make_date(y + 1, 6, 30), 'split_year'::calendar_kind
FROM generate_series(1870, 2030) AS y
ON CONFLICT ("label") DO NOTHING;
--> statement-breakpoint
INSERT INTO "canonical_season" ("label", "starts_on", "ends_on", "calendar_kind")
SELECT y::text, make_date(y, 1, 1), make_date(y, 12, 31), 'calendar'::calendar_kind
FROM generate_series(1870, 2030) AS y
ON CONFLICT ("label") DO NOTHING;
--> statement-breakpoint
ALTER TABLE "season" ADD COLUMN IF NOT EXISTS "canonical_season_id" uuid REFERENCES "public"."canonical_season"("id");
--> statement-breakpoint
UPDATE "season" s SET "canonical_season_id" = cs."id"
FROM "canonical_season" cs
WHERE cs."label" = s."label" AND s."canonical_season_id" IS NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION kc_season_canonical_sync() RETURNS trigger AS $$
BEGIN
  IF NEW."canonical_season_id" IS NULL AND NEW."label" ~ '^[0-9]{4}(/[0-9]{2})?$' THEN
    INSERT INTO "canonical_season" ("label", "starts_on", "ends_on", "calendar_kind")
    VALUES (NEW."label", NEW."starts_on", NEW."ends_on", NEW."calendar_kind")
    ON CONFLICT ("label") DO NOTHING;
    SELECT cs."id" INTO NEW."canonical_season_id" FROM "canonical_season" cs WHERE cs."label" = NEW."label";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS season_canonical_sync ON "season";
--> statement-breakpoint
CREATE TRIGGER season_canonical_sync BEFORE INSERT ON "season"
  FOR EACH ROW EXECUTE FUNCTION kc_season_canonical_sync();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "competition" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kind" "competition_kind" NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "country_id" uuid REFERENCES "public"."country"("id"),
  "legacy_league_id" uuid REFERENCES "public"."league"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "competition_slug_format" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "competition_slug_unique" ON "competition" ("slug");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "competition_legacy_league_unique" ON "competition" ("legacy_league_id") WHERE "legacy_league_id" IS NOT NULL;
--> statement-breakpoint
-- Hver eksisterende liga bliver en konkurrence af art league. Navnet tages fra catalog_label
-- (en, ellers mul, ellers da); slug er Transfermarkt-koden (fx dk1), ellers liga-UUID'en.
INSERT INTO "competition" ("kind", "slug", "name", "country_id", "legacy_league_id")
SELECT 'league',
       'league-' || lower(regexp_replace(coalesce(tm."value", l."id"::text), '[^a-zA-Z0-9]+', '-', 'g')),
       coalesce(
         (SELECT cl."text" FROM "catalog_label" cl
          WHERE cl."entity_type" = 'league' AND cl."entity_id" = l."id" AND cl."kind" = 'label'
          ORDER BY CASE cl."locale" WHEN 'en' THEN 0 WHEN 'mul' THEN 1 WHEN 'da' THEN 2 ELSE 3 END
          LIMIT 1),
         'League ' || coalesce(tm."value", l."id"::text)),
       l."country_id", l."id"
FROM "league" l
LEFT JOIN LATERAL (
  SELECT e."value" FROM "external_id" e
  WHERE e."entity_type" = 'league' AND e."entity_id" = l."id" AND e."system" = 'transfermarkt'
  ORDER BY e."created_at" LIMIT 1
) tm ON true
ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "competition_season" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "competition_id" uuid NOT NULL REFERENCES "public"."competition"("id"),
  "season_id" uuid NOT NULL REFERENCES "public"."canonical_season"("id"),
  "legacy_season_id" uuid REFERENCES "public"."season"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "competition_season_unique" ON "competition_season" ("competition_id", "season_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "competition_season_legacy_unique" ON "competition_season" ("legacy_season_id") WHERE "legacy_season_id" IS NOT NULL;
--> statement-breakpoint
INSERT INTO "competition_season" ("competition_id", "season_id", "legacy_season_id")
SELECT c."id", s."canonical_season_id", s."id"
FROM "season" s
JOIN "competition" c ON c."legacy_league_id" = s."league_id"
WHERE s."canonical_season_id" IS NOT NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organization_season" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "public"."organization"("id"),
  "season_id" uuid NOT NULL REFERENCES "public"."canonical_season"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "organization_season_unique" ON "organization_season" ("organization_id", "season_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organization_season_season_idx" ON "organization_season" ("season_id");
--> statement-breakpoint
INSERT INTO "organization_season" ("organization_id", "season_id")
SELECT DISTINCT ts."club_id", s."canonical_season_id"
FROM "team_season" ts JOIN "season" s ON s."id" = ts."season_id"
WHERE s."canonical_season_id" IS NOT NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "organization_season" ("organization_id", "season_id")
SELECT DISTINCT nts."national_team_id", s."canonical_season_id"
FROM "national_team_season" nts JOIN "season" s ON s."id" = nts."season_id"
WHERE s."canonical_season_id" IS NOT NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "team" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "public"."organization"("id"),
  "competition_season_id" uuid NOT NULL REFERENCES "public"."competition_season"("id"),
  "legacy_team_season_id" uuid REFERENCES "public"."team_season"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "team_participation_unique" ON "team" ("organization_id", "competition_season_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "team_legacy_team_season_unique" ON "team" ("legacy_team_season_id") WHERE "legacy_team_season_id" IS NOT NULL;
--> statement-breakpoint
INSERT INTO "team" ("organization_id", "competition_season_id", "legacy_team_season_id")
SELECT ts."club_id", cs."id", ts."id"
FROM "team_season" ts
JOIN "competition_season" cs ON cs."legacy_season_id" = ts."season_id"
ON CONFLICT DO NOTHING;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "external_ref" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source" text NOT NULL,
  "entity_kind" text NOT NULL,
  "external_id" text NOT NULL,
  "internal_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "external_ref_entity_kind_check" CHECK ("entity_kind" IN
    ('organization', 'competition', 'canonical_season', 'manufacturer', 'sponsor', 'kit'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "external_ref_source_kind_value_unique" ON "external_ref" ("source", "entity_kind", "external_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "external_ref_internal_idx" ON "external_ref" ("entity_kind", "internal_id");
--> statement-breakpoint
-- Eksisterende eksterne ID'er for klubber, landshold og ligaer spejles ind i den nye model.
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT e."system", 'organization', e."value", e."entity_id"
FROM "external_id" e
JOIN "organization" o ON o."id" = e."entity_id"
WHERE e."entity_type" IN ('club', 'national_team')
ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO "external_ref" ("source", "entity_kind", "external_id", "internal_id")
SELECT e."system", 'competition', e."value", c."id"
FROM "external_id" e
JOIN "competition" c ON c."legacy_league_id" = e."entity_id"
WHERE e."entity_type" = 'league'
ON CONFLICT DO NOTHING;
