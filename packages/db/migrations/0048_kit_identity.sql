-- 0048_kit_identity
-- Unique kit identity in the organization model: a Kit belongs to an organization_season and is unique on
-- (organization_season_id, type, gk_slot, variant_slug, ordinal). gk_slot 0 = not a numbered
-- goalkeeper kit, variant_slug '' = the league's standard edition, ordinal 1 = first edition of the type.
-- The new columns have default values, so existing rows and the old write flow work unchanged.
-- organization_season_id is filled by the data migration script (@kit/ingest migrate-legacy-kits).
-- New tables: kit_image (images with source and hash), kit_competition, sponsor, kit_sponsor,
-- kit_source (provenance per source, upsert key (source, external_id)).
-- Safe to run again: all statements are guarded.
--
-- Down:
--   DROP TABLE IF EXISTS "kit_source", "kit_sponsor", "sponsor", "kit_competition", "kit_image";
--   DROP INDEX IF EXISTS "kit_identity_unique";
--   ALTER TABLE "kit" DROP CONSTRAINT IF EXISTS "kit_identity_shape";
--   ALTER TABLE "kit" DROP COLUMN IF EXISTS "ordinal", DROP COLUMN IF EXISTS "variant_slug",
--     DROP COLUMN IF EXISTS "gk_slot", DROP COLUMN IF EXISTS "organization_season_id";

ALTER TABLE "kit" ADD COLUMN IF NOT EXISTS "organization_season_id" uuid REFERENCES "public"."organization_season"("id");
--> statement-breakpoint
ALTER TABLE "kit" ADD COLUMN IF NOT EXISTS "gk_slot" smallint DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "kit" ADD COLUMN IF NOT EXISTS "variant_slug" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "kit" ADD COLUMN IF NOT EXISTS "ordinal" smallint DEFAULT 1 NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "kit" ADD CONSTRAINT "kit_identity_shape" CHECK (
    "gk_slot" >= 0 AND "ordinal" >= 1 AND "variant_slug" ~ '^([a-z0-9]+(-[a-z0-9]+)*)?$'
    AND ("type" = 'gk' OR "gk_slot" = 0)
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kit_identity_unique"
  ON "kit" ("organization_season_id", "type", "gk_slot", "variant_slug", "ordinal")
  WHERE "organization_season_id" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kit_organization_season_idx" ON "kit" ("organization_season_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kit_image" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_id" uuid NOT NULL REFERENCES "public"."kit"("id") ON DELETE cascade,
  "role" text DEFAULT 'primary' NOT NULL,
  "sort_order" smallint DEFAULT 0 NOT NULL,
  "source_image_url" text NOT NULL,
  "object_key" text,
  "sha256" text,
  "content_type" text,
  "byte_size" integer,
  "rights" "kit_photo_rights" DEFAULT 'unresolved' NOT NULL,
  "visibility" "kit_photo_visibility" DEFAULT 'admin_only' NOT NULL,
  "source_url_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "kit_image_role_check" CHECK ("role" IN ('primary', 'extra'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kit_image_kit_source_url_unique" ON "kit_image" ("kit_id", "source_image_url");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kit_image_one_primary" ON "kit_image" ("kit_id") WHERE "role" = 'primary';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kit_competition" (
  "kit_id" uuid NOT NULL REFERENCES "public"."kit"("id") ON DELETE cascade,
  "competition_id" uuid NOT NULL REFERENCES "public"."competition"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "kit_competition_pk" PRIMARY KEY ("kit_id", "competition_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sponsor" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sponsor_slug_unique" ON "sponsor" ("slug");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kit_sponsor" (
  "kit_id" uuid NOT NULL REFERENCES "public"."kit"("id") ON DELETE cascade,
  "sponsor_id" uuid NOT NULL REFERENCES "public"."sponsor"("id"),
  "placement" text DEFAULT 'front' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "kit_sponsor_pk" PRIMARY KEY ("kit_id", "sponsor_id", "placement"),
  CONSTRAINT "kit_sponsor_placement_check" CHECK ("placement" IN ('front', 'back', 'sleeve', 'shorts', 'other'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kit_source" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_id" uuid NOT NULL REFERENCES "public"."kit"("id") ON DELETE cascade,
  "source" text NOT NULL,
  "external_id" text,
  "legacy_ref" text,
  "source_url_id" uuid,
  "raw_page_id" uuid,
  "parser_version" text,
  "first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "kit_source_source_check" CHECK ("source" IN ('fka', 'fkapi', 'transfermarkt', 'manual', 'internet_archive')),
  CONSTRAINT "kit_source_ref_present" CHECK ("external_id" IS NOT NULL OR "legacy_ref" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kit_source_source_external_unique" ON "kit_source" ("source", "external_id") WHERE "external_id" IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kit_source_kit_legacy_unique" ON "kit_source" ("kit_id", "source", "legacy_ref") WHERE "external_id" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kit_source_kit_idx" ON "kit_source" ("kit_id");
