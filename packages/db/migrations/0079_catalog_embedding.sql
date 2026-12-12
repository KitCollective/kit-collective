-- 0079_catalog_embedding
-- pgvector for catalog matching (ADR-0093). kit_embedding holds one vector of a catalog Kit's text
-- per model and model version; vision_match_log holds the vector of Vision's read text for a match
-- the Collector confirmed. Text only: no photo, image or raw model output is stored here.
-- The server needs the pgvector extension available (image pgvector/pgvector:pg16 or the package
-- for the base image) before this runs; staging and production get it in a separate, gated step.
-- Safe to run again: every statement is guarded.
-- Down:
--   DROP TABLE IF EXISTS "vision_match_log";
--   DROP TABLE IF EXISTS "kit_embedding";
--   DROP EXTENSION IF EXISTS vector;

CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "kit_embedding" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_id" uuid NOT NULL REFERENCES "public"."kit"("id") ON DELETE CASCADE,
  "model" text NOT NULL,
  "model_version" text NOT NULL,
  "embedding" vector(768) NOT NULL,
  "source_text_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "kit_embedding_kit_model_version_unique"
  ON "kit_embedding" ("kit_id", "model", "model_version");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "kit_embedding_hnsw_cosine_idx"
  ON "kit_embedding" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "vision_match_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "public"."user"("id") ON DELETE CASCADE,
  "vision_job_id" uuid NOT NULL REFERENCES "public"."vision_log"("id") ON DELETE CASCADE,
  "catalog_kit_id" uuid NOT NULL REFERENCES "public"."kit"("id") ON DELETE CASCADE,
  "model" text NOT NULL,
  "model_version" text NOT NULL,
  "embedding" vector(768) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vision_match_log_user_idx" ON "vision_match_log" ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vision_match_log_vision_job_idx" ON "vision_match_log" ("vision_job_id");
