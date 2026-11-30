import type { KitType } from "@kit/domain";
import { type ConnectionSource, inTransaction, type Queryable } from "./db.js";
import {
  FKA_KIT_PARSER_NAME,
  FKA_KIT_PARSER_VERSION,
  type FkaKitCandidate,
  parseFkaKitPage,
} from "./fka-kit-parser.js";
import { recordIssue, resolveOpenIssuesForUrl } from "./issues.js";
import { promoteKit } from "./kit-promoter.js";
import { type KitResolver, type ValidationContext, validateKitCandidate } from "./kit-validator.js";
import { PgKitResolver } from "./pg-kit-resolver.js";
import { type ClaimedParseItem, claimParseBatch } from "./queue.js";
import type { RawStore } from "./raw-store.js";
import { enqueueWebhook } from "./webhooks.js";

export type ParseWorkerDeps = {
  db: ConnectionSource;
  rawStore: RawStore;
  workerId: string;
  webhookUrl?: string | null;
  batchSize?: number;
  resolverFactory?: (db: Queryable) => KitResolver;
  log?: (event: string, data: Record<string, unknown>) => void;
};

export type ParseItemResult = "validated" | "quarantined" | "failed";

async function finishItem(
  db: Queryable,
  itemId: string,
  status: ParseItemResult,
  errorCode: string | null,
): Promise<void> {
  await db.query(
    `UPDATE ingest_job_item SET status = $2, last_error_code = $3, locked_by = NULL, locked_at = NULL,
            updated_at = now() WHERE id = $1`,
    [itemId, status, errorCode],
  );
}

async function loadContext(db: Queryable, item: ClaimedParseItem) {
  const result = await db.query<{
    url: string;
    external_id: string;
    html_object_key: string | null;
    markdown_object_key: string | null;
    organization_id: string | null;
    organization_season_id: string | null;
    expected_type: KitType | null;
    expected_gk_slot: number | null;
    expected_variant_slug: string | null;
    expected_ordinal: number | null;
    has_match: boolean;
  }>(
    `SELECT su.url, su.external_id, rp.html_object_key, rp.markdown_object_key,
            m.organization_id, m.organization_season_id, m.expected_type, m.expected_gk_slot,
            m.expected_variant_slug, m.expected_ordinal, (m.source_url_id IS NOT NULL) AS has_match
     FROM source_url su
     JOIN raw_page rp ON rp.id = $2
     LEFT JOIN source_url_match m ON m.source_url_id = su.id AND m.match_status <> 'rejected'
     WHERE su.id = $1`,
    [item.sourceUrlId, item.rawPageId],
  );
  return result.rows[0] ?? null;
}

/**
 * Processes one item: load raw content → FkaKitParser → parse_result → KitValidator →
 * KitPromoter. Promotion and item status are written in one transaction; if anything fails, all of it
 * is rolled back and the page lands in the issue list with a reason code (quarantine), ready to rerun.
 */
export async function processParseItem(
  deps: ParseWorkerDeps,
  item: ClaimedParseItem,
): Promise<ParseItemResult> {
  const resolverFactory = deps.resolverFactory ?? ((db: Queryable) => new PgKitResolver(db));
  const ctx = await loadContext(deps.db, item);
  if (!ctx) {
    await finishItem(deps.db, item.id, "failed", "raw_missing");
    return "failed";
  }
  const issueBase = {
    sourceUrlId: item.sourceUrlId,
    jobItemId: item.id,
    rawPageId: item.rawPageId,
  };

  // revalidate reuses the candidate from the current parser version, if there is one.
  let candidate: FkaKitCandidate | null = null;
  let parseResultId: string | null = null;
  if (item.jobMode === "revalidate") {
    const existing = await deps.db.query<{ id: string; candidate: FkaKitCandidate | null }>(
      `SELECT id, candidate FROM parse_result
       WHERE raw_page_id = $1 AND parser_name = $2 AND parser_version = $3 AND ok`,
      [item.rawPageId, FKA_KIT_PARSER_NAME, FKA_KIT_PARSER_VERSION],
    );
    candidate = existing.rows[0]?.candidate ?? null;
    parseResultId = existing.rows[0]?.id ?? null;
  }

  if (!candidate) {
    const html = ctx.html_object_key ? await deps.rawStore.get(ctx.html_object_key) : null;
    const markdown = ctx.markdown_object_key
      ? await deps.rawStore.get(ctx.markdown_object_key)
      : null;
    if (html === null && markdown === null) {
      await inTransaction(deps.db, async (tx) => {
        await recordIssue(tx, {
          ...issueBase,
          code: "raw_missing",
          severity: "error",
          stage: "parse",
          message: "Raw HTML/markdown not found in object storage",
        });
        await finishItem(tx, item.id, "failed", "raw_missing");
      });
      return "failed";
    }
    const outcome = parseFkaKitPage({ url: ctx.url, rawHtml: html, markdown });
    const stored = await deps.db.query<{ id: string }>(
      `INSERT INTO parse_result (raw_page_id, source_url_id, parser_name, parser_version, candidate, ok)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (raw_page_id, parser_name, parser_version) DO UPDATE SET
         candidate = EXCLUDED.candidate, ok = EXCLUDED.ok, created_at = now()
       RETURNING id`,
      [
        item.rawPageId,
        item.sourceUrlId,
        FKA_KIT_PARSER_NAME,
        FKA_KIT_PARSER_VERSION,
        outcome.ok ? JSON.stringify(outcome.candidate) : JSON.stringify({ error: outcome.code }),
        outcome.ok,
      ],
    );
    parseResultId = stored.rows[0]?.id ?? null;
    if (!outcome.ok) {
      await inTransaction(deps.db, async (tx) => {
        await recordIssue(tx, {
          ...issueBase,
          parseResultId,
          code: outcome.code === "bad_url" ? "not_a_kit_page" : outcome.code,
          severity: "error",
          stage: "parse",
          message: outcome.message,
        });
        await finishItem(tx, item.id, "quarantined", outcome.code);
      });
      return "quarantined";
    }
    candidate = outcome.candidate;
  }

  const context: ValidationContext = {
    sourceUrlId: item.sourceUrlId,
    registryExternalId: ctx.external_id,
    match: ctx.has_match
      ? {
          organizationId: ctx.organization_id,
          organizationSeasonId: ctx.organization_season_id,
          expectedType: ctx.expected_type,
          expectedGkSlot: ctx.expected_gk_slot,
          expectedVariantSlug: ctx.expected_variant_slug,
          expectedOrdinal: ctx.expected_ordinal,
        }
      : null,
  };
  const validation = await validateKitCandidate(candidate, context, resolverFactory(deps.db));
  if (!validation.ok) {
    const firstError = validation.findings.find((f) => f.severity === "error");
    await inTransaction(deps.db, async (tx) => {
      for (const finding of validation.findings) {
        await recordIssue(tx, {
          ...issueBase,
          parseResultId,
          code: finding.code,
          severity: finding.severity,
          stage: "validate",
          field: finding.field ?? null,
          message: finding.message,
          details: finding.details ?? null,
        });
      }
      await finishItem(tx, item.id, "quarantined", firstError?.code ?? "validation_failed");
    });
    return "quarantined";
  }

  const validCandidate = candidate;
  try {
    await inTransaction(deps.db, async (tx) => {
      const promoted = await promoteKit(tx, {
        candidate: validCandidate,
        resolved: validation.resolved,
        sourceUrlId: item.sourceUrlId,
        rawPageId: item.rawPageId,
      });
      // Old issues for the page are closed before new warnings are written.
      await resolveOpenIssuesForUrl(
        tx,
        item.sourceUrlId,
        ["parse", "validate", "promote"],
        "auto: promoted",
      );
      for (const finding of [...validation.findings, ...promoted.conflicts]) {
        await recordIssue(tx, {
          ...issueBase,
          parseResultId,
          code: finding.code,
          severity: finding.severity,
          stage: finding.code === "conflict" ? "promote" : "validate",
          field: finding.field ?? null,
          entityKind: "kit",
          entityId: promoted.kitId,
          message: finding.message,
          details: finding.details ?? null,
        });
      }
      await finishItem(tx, item.id, "validated", null);
    });
    return "validated";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await inTransaction(deps.db, async (tx) => {
      await recordIssue(tx, {
        ...issueBase,
        parseResultId,
        code: "promote_failed",
        severity: "error",
        stage: "promote",
        message: message.slice(0, 1000),
      });
      await finishItem(tx, item.id, "quarantined", "promote_failed");
    });
    deps.log?.("promote.failed", { itemId: item.id, message });
    return "quarantined";
  }
}

export async function processParseBatch(
  deps: ParseWorkerDeps,
): Promise<Record<ParseItemResult, number> & { claimed: number }> {
  const items = await claimParseBatch(deps.db, deps.workerId, deps.batchSize ?? 25);
  const counts = { claimed: items.length, validated: 0, quarantined: 0, failed: 0 };
  for (const item of items) {
    const result = await processParseItem(deps, item);
    counts[result] += 1;
  }
  if (items.length > 0) {
    deps.log?.("parse.batch", counts);
  }
  return counts;
}

/**
 * Finishes jobs with no open items: completed, or failed if nothing succeeded.
 * Sends job.completed / job.failed as a webhook.
 */
export async function finalizeJobs(
  db: Queryable,
  webhookUrl: string | null,
): Promise<{ jobId: string; status: string }[]> {
  const done = await db.query<{ id: string; status: string }>(
    `UPDATE ingest_job j SET
       status = CASE WHEN EXISTS (SELECT 1 FROM ingest_job_item i WHERE i.job_id = j.id AND i.status = 'validated')
                       OR NOT EXISTS (SELECT 1 FROM ingest_job_item i WHERE i.job_id = j.id
                                      AND i.status IN ('failed', 'quarantined'))
                     THEN 'completed'::ingest_job_status ELSE 'failed'::ingest_job_status END,
       finished_at = now(), updated_at = now()
     WHERE j.status IN ('queued', 'running')
       AND NOT EXISTS (SELECT 1 FROM ingest_job_item i WHERE i.job_id = j.id
                       AND i.status IN ('pending', 'fetching', 'fetched', 'parsing'))
     RETURNING j.id, j.status::text AS status`,
  );
  for (const row of done.rows) {
    await enqueueWebhook(
      db,
      row.id,
      row.status === "completed" ? "job.completed" : "job.failed",
      webhookUrl,
    );
  }
  return done.rows.map((row) => ({ jobId: row.id, status: row.status }));
}
