-- 0049_ingest_registry
-- URL registry and ingest operations (ADR-0072):
--   sitemap_import            one row per imported sitemap file
--   source_url                one row per unique source page, UNIQUE (source, external_id) and (source, url)
--   source_url_match          what the URL is mapped to (organization, organization season, kit), one current row
--   source_url_match_history  earlier mappings, so a remapping never deletes the old one
--   raw_page                  immutable raw content (sha256 + R2 keys), never overwritten
--   source_url_fetch          the source log: one fetch attempt with method, HTTP status, credits and provider ref
--   parse_result              candidate from a versioned parser
--   ingest_job, ingest_job_item  jobs from the admin panel and their URLs (the Postgres queue: SKIP LOCKED)
--   ingest_issue              the error list with cause codes, open errors are unique on fingerprint
--   ingest_idempotency_key    responses to POST calls with Idempotency-Key
--   ingest_webhook_delivery   outgoing signed webhooks
-- Finally kit_image and kit_source get foreign keys to source_url and raw_page.
-- Safe to run again: all statements are guarded.
--
-- Down:
--   ALTER TABLE "kit_source" DROP CONSTRAINT IF EXISTS "kit_source_raw_page_id_fk";
--   ALTER TABLE "kit_source" DROP CONSTRAINT IF EXISTS "kit_source_source_url_id_fk";
--   ALTER TABLE "kit_image" DROP CONSTRAINT IF EXISTS "kit_image_source_url_id_fk";
--   DROP TABLE IF EXISTS "ingest_webhook_delivery", "ingest_idempotency_key", "ingest_issue",
--     "ingest_job_item", "ingest_job", "parse_result", "source_url_fetch", "raw_page",
--     "source_url_match_history", "source_url_match", "source_url", "sitemap_import";
--   DROP TYPE IF EXISTS "ingest_item_status", "ingest_job_status", "ingest_job_mode",
--     "ingest_job_scope", "source_fetch_method", "source_match_method", "source_match_status",
--     "source_url_status", "source_item_kind", "ingest_source";

DO $$ BEGIN CREATE TYPE "ingest_source" AS ENUM ('fka', 'transfermarkt');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "source_item_kind" AS ENUM ('kit', 'gk_kit', 'training', 'merchandise', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "source_url_status" AS ENUM ('new', 'fetched', 'failed', 'ignored', 'blocked');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "source_match_status" AS ENUM ('unmatched', 'org_matched', 'season_matched', 'kit_linked', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "source_match_method" AS ENUM ('csv_import', 'slug_rule', 'parsed_page', 'legacy_kit', 'manual');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "source_fetch_method" AS ENUM ('firecrawl_batch', 'firecrawl_single', 'manual_save', 'internet_archive');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "ingest_job_scope" AS ENUM ('url', 'urls', 'clubs', 'season_range');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "ingest_job_mode" AS ENUM ('fetch', 'reparse', 'revalidate');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "ingest_job_status" AS ENUM ('queued', 'running', 'paused', 'paused_blocked', 'completed', 'failed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "ingest_item_status" AS ENUM ('pending', 'fetching', 'fetched', 'parsing', 'validated', 'quarantined', 'failed', 'skipped', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sitemap_import" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source" "ingest_source" DEFAULT 'fka' NOT NULL,
  "filename" text NOT NULL,
  "file_sha256" text NOT NULL,
  "imported_at" timestamp with time zone DEFAULT now() NOT NULL,
  "row_count" integer DEFAULT 0 NOT NULL,
  "new_count" integer DEFAULT 0 NOT NULL,
  "seen_again_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sitemap_import_file_unique" ON "sitemap_import" ("source", "file_sha256");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "source_url" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source" "ingest_source" NOT NULL,
  "external_id" text NOT NULL,
  "url" text NOT NULL,
  "slug" text NOT NULL,
  "slug_stem" text NOT NULL,
  "slug_team" text,
  "slug_season_raw" text,
  "slug_remainder" text,
  "item_kind" "source_item_kind" NOT NULL,
  "kit_type_hint" "kit_type",
  "variant_hint" text,
  "status" "source_url_status" DEFAULT 'new' NOT NULL,
  "ignore_reason" text,
  "first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_in_sitemap_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_checked_at" timestamp with time zone,
  "last_fetched_ok_at" timestamp with time zone,
  "last_http_status" integer,
  "last_fetch_method" "source_fetch_method",
  "fetch_attempts" integer DEFAULT 0 NOT NULL,
  "credits_used_total" integer DEFAULT 0 NOT NULL,
  "first_import_id" uuid REFERENCES "public"."sitemap_import"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "source_url_ignored_has_reason" CHECK ("status" <> 'ignored' OR "ignore_reason" IS NOT NULL)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "source_url_source_external_unique" ON "source_url" ("source", "external_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "source_url_source_url_unique" ON "source_url" ("source", "url");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_slug_stem_idx" ON "source_url" ("source", "slug_stem");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_slug_team_idx" ON "source_url" ("source", "slug_team");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_status_idx" ON "source_url" ("status", "item_kind");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "source_url_match" (
  "source_url_id" uuid PRIMARY KEY NOT NULL REFERENCES "public"."source_url"("id") ON DELETE cascade,
  "organization_id" uuid REFERENCES "public"."organization"("id"),
  "organization_season_id" uuid REFERENCES "public"."organization_season"("id"),
  "kit_id" uuid REFERENCES "public"."kit"("id"),
  "match_status" "source_match_status" DEFAULT 'unmatched' NOT NULL,
  "match_method" "source_match_method" NOT NULL,
  "expected_season_label" text,
  "expected_type" "kit_type",
  "expected_variant" text,
  "expected_gk_slot" smallint,
  "expected_variant_slug" text,
  "expected_ordinal" smallint,
  "confidence" numeric(4, 3),
  "matched_at" timestamp with time zone DEFAULT now() NOT NULL,
  "matched_by" text,
  CONSTRAINT "source_url_match_shape" CHECK (
    ("match_status" <> 'kit_linked' OR "kit_id" IS NOT NULL)
    AND ("match_status" NOT IN ('season_matched', 'kit_linked') OR "organization_season_id" IS NOT NULL)
    AND ("match_status" = 'unmatched' OR "match_status" = 'rejected' OR "organization_id" IS NOT NULL)
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_match_org_idx" ON "source_url_match" ("organization_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_match_org_season_idx" ON "source_url_match" ("organization_season_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_match_kit_idx" ON "source_url_match" ("kit_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "source_url_match_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_url_id" uuid NOT NULL REFERENCES "public"."source_url"("id") ON DELETE cascade,
  "previous" jsonb,
  "next" jsonb NOT NULL,
  "changed_at" timestamp with time zone DEFAULT now() NOT NULL,
  "changed_by" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_match_history_url_idx" ON "source_url_match_history" ("source_url_id", "changed_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "raw_page" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_url_id" uuid NOT NULL REFERENCES "public"."source_url"("id"),
  "url" text NOT NULL,
  "http_status" integer NOT NULL,
  "sha256" text NOT NULL,
  "html_object_key" text,
  "markdown_object_key" text,
  "byte_size" integer,
  "fetch_method" "source_fetch_method" NOT NULL,
  "provider_ref" text,
  "fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "raw_page_url_sha_unique" ON "raw_page" ("source_url_id", "sha256");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ingest_job" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_kind" "ingest_job_scope" NOT NULL,
  "scope" jsonb NOT NULL,
  "mode" "ingest_job_mode" NOT NULL,
  "status" "ingest_job_status" DEFAULT 'queued' NOT NULL,
  "status_reason" text,
  "requested_by" text,
  "idempotency_key" text,
  "callback_url" text,
  "max_credits" integer,
  "credits_estimated" integer DEFAULT 0 NOT NULL,
  "credits_used" integer DEFAULT 0 NOT NULL,
  "item_total" integer DEFAULT 0 NOT NULL,
  "blocked_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "started_at" timestamp with time zone,
  "paused_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ingest_job_max_credits_positive" CHECK ("max_credits" IS NULL OR "max_credits" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ingest_job_idempotency_unique" ON "ingest_job" ("idempotency_key") WHERE "idempotency_key" IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingest_job_status_idx" ON "ingest_job" ("status", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ingest_job_item" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid NOT NULL REFERENCES "public"."ingest_job"("id") ON DELETE cascade,
  "source_url_id" uuid NOT NULL REFERENCES "public"."source_url"("id"),
  "status" "ingest_item_status" DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "credits_used" integer DEFAULT 0 NOT NULL,
  "last_error_code" text,
  "raw_page_id" uuid REFERENCES "public"."raw_page"("id"),
  "locked_by" text,
  "locked_at" timestamp with time zone,
  "next_attempt_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ingest_job_item_job_url_unique" ON "ingest_job_item" ("job_id", "source_url_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingest_job_item_claim_idx" ON "ingest_job_item" ("status", "job_id", "next_attempt_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingest_job_item_url_idx" ON "ingest_job_item" ("source_url_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "source_url_fetch" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source_url_id" uuid NOT NULL REFERENCES "public"."source_url"("id"),
  "job_item_id" uuid REFERENCES "public"."ingest_job_item"("id") ON DELETE set null,
  "method" "source_fetch_method" NOT NULL,
  "fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
  "http_status" integer,
  "credits_used" integer DEFAULT 0 NOT NULL,
  "error_code" text,
  "error_message" text,
  "provider_ref" text,
  "raw_page_id" uuid REFERENCES "public"."raw_page"("id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "source_url_fetch_url_idx" ON "source_url_fetch" ("source_url_id", "fetched_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "parse_result" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "raw_page_id" uuid NOT NULL REFERENCES "public"."raw_page"("id"),
  "source_url_id" uuid NOT NULL REFERENCES "public"."source_url"("id"),
  "parser_name" text NOT NULL,
  "parser_version" integer NOT NULL,
  "candidate" jsonb,
  "ok" boolean NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "parse_result_page_parser_unique" ON "parse_result" ("raw_page_id", "parser_name", "parser_version");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ingest_issue" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" text NOT NULL,
  "severity" text DEFAULT 'error' NOT NULL,
  "stage" text NOT NULL,
  "fingerprint" text NOT NULL,
  "source_url_id" uuid REFERENCES "public"."source_url"("id"),
  "job_item_id" uuid REFERENCES "public"."ingest_job_item"("id") ON DELETE set null,
  "raw_page_id" uuid REFERENCES "public"."raw_page"("id"),
  "parse_result_id" uuid REFERENCES "public"."parse_result"("id"),
  "entity_kind" text,
  "entity_id" uuid,
  "field" text,
  "message" text NOT NULL,
  "details" jsonb,
  "occurrences" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "resolved_at" timestamp with time zone,
  "resolved_by" text,
  "resolution" text,
  CONSTRAINT "ingest_issue_severity_check" CHECK ("severity" IN ('error', 'warning')),
  CONSTRAINT "ingest_issue_stage_check" CHECK ("stage" IN ('import', 'legacy_migration', 'fetch', 'parse', 'validate', 'promote')),
  CONSTRAINT "ingest_issue_code_format" CHECK ("code" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ingest_issue_open_fingerprint_unique" ON "ingest_issue" ("fingerprint") WHERE "resolved_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingest_issue_code_idx" ON "ingest_issue" ("code", "severity") WHERE "resolved_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingest_issue_url_idx" ON "ingest_issue" ("source_url_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ingest_idempotency_key" (
  "key" text NOT NULL,
  "route" text NOT NULL,
  "request_sha256" text NOT NULL,
  "status_code" integer NOT NULL,
  "response" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ingest_idempotency_key_pk" PRIMARY KEY ("key", "route")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ingest_webhook_delivery" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_id" uuid NOT NULL REFERENCES "public"."ingest_job"("id") ON DELETE cascade,
  "event" text NOT NULL,
  "url" text NOT NULL,
  "payload" jsonb NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "last_status_code" integer,
  "last_error" text,
  "delivered_at" timestamp with time zone,
  "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "ingest_webhook_event_check" CHECK ("event" IN ('job.completed', 'job.failed', 'job.blocked'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ingest_webhook_job_event_unique" ON "ingest_webhook_delivery" ("job_id", "event");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ingest_webhook_pending_idx" ON "ingest_webhook_delivery" ("next_attempt_at") WHERE "delivered_at" IS NULL;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "kit_image" ADD CONSTRAINT "kit_image_source_url_id_fk"
    FOREIGN KEY ("source_url_id") REFERENCES "public"."source_url"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "kit_source" ADD CONSTRAINT "kit_source_source_url_id_fk"
    FOREIGN KEY ("source_url_id") REFERENCES "public"."source_url"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "kit_source" ADD CONSTRAINT "kit_source_raw_page_id_fk"
    FOREIGN KEY ("raw_page_id") REFERENCES "public"."raw_page"("id");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
