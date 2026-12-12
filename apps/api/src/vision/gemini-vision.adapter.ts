import {
  VISION_CONFIDENCE_PRESELECT,
  VISION_CONFIDENCE_SUGGEST,
  VISION_GROUPING_CHUNK_SIZE,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import { Logger } from "@nestjs/common";
import {
  decodeGroupingVisionGroups,
  type GroupingPriorGroup,
  groupingVisionPrompt,
} from "./grouping-vision-prompt.js";
import {
  decodeCatalogMatch,
  decodeIdentityVisionHints,
  type IdentityCatalogMatchCandidate,
  type IdentityRefinementCandidate,
  type IdentityVisionHints,
  identityCatalogMatchUserPrompt,
  identityPhotoFingerprint,
  identitySquadSeasonUserPrompt,
  identityVisionPhotoRoles,
  identityVisionPrompt,
  identityVisionRefinementUserPrompt,
  pickAllowedSeasonHint,
} from "./identity-vision-prompt.js";
import { NoopVisionAdapter } from "./noop-vision.adapter.js";
import {
  buildOpenRouterCatalogMatchBody,
  buildOpenRouterGroupingBody,
  buildOpenRouterIdentityBody,
  buildOpenRouterIdentityRefinementBody,
  buildOpenRouterSquadSeasonBody,
  extractOpenRouterMessageText,
  OPENROUTER_CHAT_URL,
  OPENROUTER_VISION_MODEL,
  openRouterVisionApiKey,
  openRouterVisionHeaders,
  resolveVisionTransport,
} from "./openrouter-vision.js";
import type {
  VisionAdapter,
  VisionGroupingInferenceResult,
  VisionGroupingOptions,
  VisionGroupingPhotoInput,
  VisionIdentityPhotoInput,
  VisionInferenceResult,
} from "./vision.adapter.js";
import { VisionCatalogMapper } from "./vision-catalog-mapper.js";
import { encodeVisionEvalRaw } from "./vision-confidence.js";
import { type GroupingChunkGroup, groupInChunks } from "./vision-grouping-chunks.js";
import { type CatalogSideKind, scoreLabelMatch } from "./vision-kit-lock.js";
import { isTransientVisionStatus, VisionTransientError } from "./vision-read-retry.js";
import {
  catalogCoversFirstLook,
  firmSeasonHint,
  resolveCatalogMatch,
  SAME_SEASON_FLOOR,
  type SideKitCandidate,
  seasonSuggestionsFrom,
} from "./vision-season-match.js";

const GEMINI_MODEL = "gemini-2.5-flash-lite";
const GEMINI_TIMEOUT_MS = 15_000;
/**
 * One grouping call of up to `VISION_GROUPING_CHUNK_SIZE` new photos. Measured at 3.5-4 s for
 * 20 photos on `gemini-3.5-flash-lite`; the margin covers a slow provider, not a bigger call.
 */
const GROUPING_CHUNK_TIMEOUT_MS = 45_000;

/** A model reply: the text, or the HTTP status that refused it. */
type ModelReply = { ok: true; text: string | null } | { ok: false; status: number };

/** A call that never reached the model, or ran out of time, may work when asked again. */
async function fetchModel(url: string, init: RequestInit & { signal: AbortSignal }) {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw new VisionTransientError(init.signal.aborted ? "timeout" : "network", { cause: error });
  }
}

/** The first look's text. A refusal that may pass throws; any other refusal reads nothing. */
function firstLookText(reply: ModelReply): string | null {
  if (reply.ok) {
    return reply.text;
  }
  if (isTransientVisionStatus(reply.status)) {
    throw new VisionTransientError(`HTTP ${reply.status}`, { status: reply.status });
  }
  return null;
}

type GeminiPart = { text?: string; inline_data?: { mime_type: string; data: string } };

export type GeminiVisionAdapterOptions = {
  /** Time limit for one grouping call. */
  groupingChunkTimeoutMs?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function extractGeminiText(body: unknown): string | null {
  if (!isRecord(body)) {
    return null;
  }

  const candidates = body.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null;
  }

  const firstCandidate = candidates[0];
  if (!isRecord(firstCandidate)) {
    return null;
  }

  const content = firstCandidate.content;
  if (!isRecord(content)) {
    return null;
  }

  const parts = content.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    return null;
  }

  const firstPart = parts[0];
  if (!isRecord(firstPart) || typeof firstPart.text !== "string") {
    return null;
  }

  return firstPart.text;
}

type Side = { id: string; kind: CatalogSideKind };

/** The mapped side, when it is sure enough to be suggested at all. */
function identifiedSide(mapped: VisionInferenceResult | null): Side | null {
  const sides: Array<[CatalogSideKind, string | undefined, number | undefined]> = [
    ["national_team", mapped?.nationalTeamId, mapped?.confidences?.nationalTeam],
    ["club", mapped?.clubId, mapped?.confidences?.club],
  ];
  for (const [kind, id, confidence] of sides) {
    if (id && (confidence ?? mapped?.confidences?.overall ?? 0) >= VISION_CONFIDENCE_SUGGEST) {
      return { kind, id };
    }
  }
  return null;
}

/** National teams have no season rows of their own: the read year is matched on the kits'. */
function seasonIdForLabel(
  candidates: readonly SideKitCandidate[],
  seasonHint: string | undefined,
): string | undefined {
  if (!seasonHint) {
    return undefined;
  }
  return candidates
    .map((row) => ({ seasonId: row.seasonId, score: scoreLabelMatch(row.seasonLabel, seasonHint) }))
    .filter((row) => row.score >= SAME_SEASON_FLOOR)
    .sort((left, right) => right.score - left.score)[0]?.seasonId;
}

export class GeminiVisionAdapter implements VisionAdapter {
  private readonly mapper: VisionCatalogMapper;
  private readonly groupingChunkTimeoutMs: number;
  private readonly logger = new Logger(GeminiVisionAdapter.name);

  constructor(db: Db, options: GeminiVisionAdapterOptions = {}) {
    this.mapper = new VisionCatalogMapper(db);
    this.groupingChunkTimeoutMs = options.groupingChunkTimeoutMs ?? GROUPING_CHUNK_TIMEOUT_MS;
  }

  /**
   * Reads one jersey. Throws `VisionTransientError` when the first look failed for a reason that
   * may pass (see `vision-read-retry`); every other failure reads nothing (`null`).
   */
  async infer(photos: VisionIdentityPhotoInput[]): Promise<VisionInferenceResult | null> {
    const transport = resolveVisionTransport();
    const usable = photos.filter((photo) => photo.bytes.byteLength >= 32);
    if (transport === "noop" || usable.length === 0) {
      return null;
    }

    const started = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
    const photoMeta = {
      photoCount: usable.length,
      photoBytes: usable.map((photo) => photo.bytes.byteLength),
      photoFingerprint: identityPhotoFingerprint(usable),
    };

    try {
      const text = firstLookText(
        transport === "openrouter"
          ? await this.postOpenRouter(buildOpenRouterIdentityBody(usable), controller.signal)
          : await this.postGeminiGenerateContent(identityGeminiParts(usable), controller.signal),
      );

      const structured = decodeIdentityVisionHints(text);
      if (!structured) {
        return null;
      }

      let mapped = await this.mapper.mapHints(structured);
      const side = identifiedSide(mapped);
      // A manufacturer and sponsor that name one kit are read off the shirt: keep that lock.
      const sponsorLocked = Boolean(mapped?.catalogKitId && structured.sponsorHint);
      let sideMatched: VisionInferenceResult | null = null;
      if (mapped && side && !sponsorLocked) {
        sideMatched = await this.matchSideKits(mapped, side, structured, usable, transport);
      }

      if (sideMatched) {
        mapped = sideMatched;
      } else if (!mapped?.catalogKitId) {
        const candidates = await this.mapper.listObservableKitHits(structured);
        // Kits from another era would only overwrite what the first look read.
        const covered = catalogCoversFirstLook(candidates, structured);
        if (candidates.length > 1 && covered.season) {
          const refineText =
            transport === "openrouter"
              ? await this.completeOpenRouter(
                  buildOpenRouterIdentityRefinementBody(usable, candidates),
                  controller.signal,
                )
              : await this.completeGeminiRefinement(usable, candidates, controller.signal);
          const refined = decodeIdentityVisionHints(refineText);
          if (refined) {
            const second = await this.mapper.mapHints(
              {
                ...structured,
                seasonHint: refined.seasonHint ?? structured.seasonHint,
                kitType: (covered.kitType && refined.kitType) || structured.kitType,
              },
              { amongKitIds: candidates.map((candidate) => candidate.kitId) },
            );
            if (second) {
              mapped = second;
            }
          }
        } else if (
          mapped?.playerId &&
          mapped.clubId &&
          !mapped.seasonId &&
          !firmSeasonHint(structured)
        ) {
          try {
            const squadController = new AbortController();
            const squadTimeout = setTimeout(() => squadController.abort(), GEMINI_TIMEOUT_MS);
            mapped = await this.refineSquadSeason(
              mapped,
              usable,
              transport,
              squadController.signal,
            );
            clearTimeout(squadTimeout);
          } catch {
            // A failed second look must keep the mapped player and club.
          }
        }
      }

      if (!mapped) {
        return null;
      }

      return {
        ...mapped,
        visionRaw: encodeVisionEvalRaw(
          structured,
          mapped.kitHitCount,
          photoMeta,
          mapped.seasonSuggestions,
        ),
        latencyMs: Date.now() - started,
        model: transport === "openrouter" ? OPENROUTER_VISION_MODEL : GEMINI_MODEL,
      };
    } catch (error) {
      if (error instanceof VisionTransientError) {
        throw error;
      }
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  async inferGrouping(
    photos: VisionGroupingPhotoInput[],
    options: VisionGroupingOptions = {},
  ): Promise<VisionGroupingInferenceResult | null> {
    const transport = resolveVisionTransport();
    const priorGroups = options.priorGroups ?? [];
    if (transport === "noop" || photos.length === 0) {
      return null;
    }
    if (photos.length < 2 && priorGroups.length === 0) {
      return null;
    }

    const started = Date.now();
    const chunkSize = options.chunkSize ?? VISION_GROUPING_CHUNK_SIZE;
    const plannedCalls = Math.ceil(photos.length / chunkSize);
    let callNumber = 0;
    const outcome = await groupInChunks(
      photos,
      priorGroups,
      async (shown, carried) => {
        callNumber += 1;
        const answer = await this.groupOnce(shown, carried, transport);
        if ("failure" in answer) {
          // Counts and reasons only: never photo bytes, photo ids or the model's text.
          this.logger.warn(
            `Vision grouping call ${callNumber}/${plannedCalls} (${shown.length} photos) gave no groups: ${answer.failure}`,
          );
          return null;
        }
        return answer.groups;
      },
      { onPiles: options.onPiles, chunkSize },
    );

    const latencyMs = Date.now() - started;
    if (!outcome) {
      this.logger.warn(
        `Vision grouping gave no groups for ${photos.length} photos in ${latencyMs} ms`,
      );
      return null;
    }
    if (outcome.answered < outcome.calls) {
      this.logger.warn(
        `Vision grouping kept ${outcome.answered}/${outcome.calls} calls for ${photos.length} photos in ${latencyMs} ms`,
      );
    }

    return {
      groups: outcome.groups,
      latencyMs,
      model: transport === "openrouter" ? OPENROUTER_VISION_MODEL : GEMINI_MODEL,
    };
  }

  /** One grouping model call within its own time limit, or the reason it gave nothing. */
  private async groupOnce(
    photos: VisionGroupingPhotoInput[],
    priorGroups: GroupingPriorGroup[],
    transport: ReturnType<typeof resolveVisionTransport>,
  ): Promise<{ groups: GroupingChunkGroup[] } | { failure: string }> {
    if (photos.length < 2 && priorGroups.length === 0) {
      return { failure: "a lone photo with no shirt to join" };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.groupingChunkTimeoutMs);
    try {
      const reply =
        transport === "openrouter"
          ? await this.postOpenRouter(
              buildOpenRouterGroupingBody(photos, priorGroups),
              controller.signal,
            )
          : await this.postGeminiGenerateContent(
              groupingGeminiParts(photos, priorGroups),
              controller.signal,
            );
      if (!reply.ok) {
        return { failure: `HTTP ${reply.status}` };
      }
      if (!reply.text) {
        return { failure: "empty answer" };
      }
      const allowedPhotoIds = [
        ...photos.map((photo) => photo.photoId),
        ...priorGroups.flatMap((group) => group.photoIds),
      ];
      const groups = decodeGroupingVisionGroups(reply.text, allowedPhotoIds);
      return groups ? { groups } : { failure: "unreadable answer" };
    } catch {
      return {
        failure: controller.signal.aborted
          ? `timed out after ${this.groupingChunkTimeoutMs} ms`
          : "network error",
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * With the side known, season and kit type come from one of that side's own
   * catalog kits. `null` when the side's kits cannot judge this shirt. A match
   * that fails keeps the first look, and offers its season when a kit has it.
   */
  private async matchSideKits(
    mapped: VisionInferenceResult,
    side: Side,
    hints: IdentityVisionHints,
    photos: VisionIdentityPhotoInput[],
    transport: ReturnType<typeof resolveVisionTransport>,
  ): Promise<VisionInferenceResult | null> {
    const candidates = await this.mapper.listSideKitCandidates(side, {
      manufacturerHint: hints.manufacturerHint,
      playerId: mapped.playerId,
    });
    const covered = catalogCoversFirstLook(candidates, hints, mapped.seasonId);
    if (!covered.season) {
      return null;
    }

    let text: string | null = null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
    try {
      const sideName = (await this.mapper.sideName(side)) ?? hints.clubHint ?? "this team";
      text =
        transport === "openrouter"
          ? await this.completeOpenRouter(
              buildOpenRouterCatalogMatchBody(photos, sideName, candidates),
              controller.signal,
            )
          : await this.completeGeminiCatalogMatch(photos, sideName, candidates, controller.signal);
    } catch {
      // The first look already names the side; Save never waits on a second one.
    } finally {
      clearTimeout(timeout);
    }

    const picks = decodeCatalogMatch(text, candidates.length).flatMap((pick) => {
      const candidate = candidates[pick.index];
      return candidate ? [{ candidate, confidence: pick.confidence }] : [];
    });
    const firstLook = {
      seasonId: mapped.seasonId ?? seasonIdForLabel(candidates, hints.seasonHint),
      seasonConfidence: mapped.confidences?.season,
    };
    const outcome = resolveCatalogMatch(picks, candidates, firstLook);
    if (!outcome) {
      const seasonIsSure =
        Boolean(mapped.seasonId) &&
        (firstLook.seasonConfidence ?? 0) >= VISION_CONFIDENCE_PRESELECT;
      return {
        ...mapped,
        seasonSuggestions: seasonIsSure
          ? undefined
          : seasonSuggestionsFrom([], candidates, firstLook.seasonId),
      };
    }

    const { lock } = outcome;
    const keepsType = !covered.kitType && outcome.type !== mapped.type;
    const sameSeason = lock?.seasonId === mapped.seasonId;
    const patch =
      lock && !sameSeason ? await this.mapper.resolvePatch(lock.seasonId, hints.patchHint) : null;
    return {
      ...mapped,
      type: keepsType ? mapped.type : outcome.type,
      seasonId: lock?.seasonId,
      catalogKitId: keepsType ? undefined : lock?.catalogKitId,
      patchId: sameSeason && lock ? mapped.patchId : patch?.patchId,
      seasonSuggestions: lock
        ? undefined
        : seasonSuggestionsFrom(picks, candidates, firstLook.seasonId),
      confidences: {
        ...mapped.confidences,
        overall: mapped.confidences?.overall ?? 0,
        kitType: keepsType ? mapped.confidences?.kitType : outcome.typeConfidence,
        season: lock?.confidence,
        badge: sameSeason && lock ? mapped.confidences?.badge : patch?.score,
      },
    };
  }

  private async completeGeminiCatalogMatch(
    photos: VisionIdentityPhotoInput[],
    sideName: string,
    candidates: readonly IdentityCatalogMatchCandidate[],
    signal: AbortSignal,
  ): Promise<string | null> {
    const parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [
      { text: identityCatalogMatchUserPrompt(sideName, candidates) },
    ];
    for (const photo of photos) {
      if (photo.role) {
        parts.push({ text: `role: ${photo.role}` });
      }
      parts.push({
        inline_data: {
          mime_type: "image/jpeg",
          data: Buffer.from(photo.bytes).toString("base64"),
        },
      });
    }
    return this.fetchGeminiGenerateContent(parts, signal);
  }

  private async completeOpenRouter(
    body: ReturnType<
      | typeof buildOpenRouterIdentityBody
      | typeof buildOpenRouterIdentityRefinementBody
      | typeof buildOpenRouterCatalogMatchBody
      | typeof buildOpenRouterSquadSeasonBody
      | typeof buildOpenRouterGroupingBody
    >,
    signal: AbortSignal,
  ): Promise<string | null> {
    const reply = await this.postOpenRouter(body, signal);
    return reply.ok ? reply.text : null;
  }

  private async postOpenRouter(
    body: Parameters<GeminiVisionAdapter["completeOpenRouter"]>[0],
    signal: AbortSignal,
  ): Promise<ModelReply> {
    const apiKey = openRouterVisionApiKey();
    if (!apiKey) {
      return { ok: true, text: null };
    }

    const response = await fetchModel(OPENROUTER_CHAT_URL, {
      method: "POST",
      headers: openRouterVisionHeaders(apiKey),
      signal,
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      return { ok: false, status: response.status };
    }

    return { ok: true, text: extractOpenRouterMessageText(await response.json()) };
  }

  private async refineSquadSeason(
    mapped: VisionInferenceResult,
    photos: VisionIdentityPhotoInput[],
    transport: ReturnType<typeof resolveVisionTransport>,
    signal: AbortSignal,
  ): Promise<VisionInferenceResult> {
    const playerId = mapped.playerId;
    const clubId = mapped.clubId;
    if (!playerId || !clubId) {
      return mapped;
    }
    const labels = await this.mapper.listPlayerClubSeasonLabels(playerId, clubId);
    if (labels.length < 2) {
      return mapped;
    }
    const refineText =
      transport === "openrouter"
        ? await this.completeOpenRouter(buildOpenRouterSquadSeasonBody(photos, labels), signal)
        : await this.completeGeminiSquadSeason(photos, labels, signal);
    const refined = decodeIdentityVisionHints(refineText);
    const picked = pickAllowedSeasonHint(refined?.seasonHint, labels);
    if (!picked) {
      return mapped;
    }
    const seasonId = await this.mapper.seasonIdForPlayerClubLabel(playerId, clubId, picked);
    if (!seasonId) {
      return mapped;
    }
    return {
      ...mapped,
      seasonId,
      confidences: {
        overall: mapped.confidences?.overall ?? 80,
        club: mapped.confidences?.club,
        nationalTeam: mapped.confidences?.nationalTeam,
        season: 80,
        kitType: mapped.confidences?.kitType,
        player: mapped.confidences?.player,
        badge: mapped.confidences?.badge,
      },
    };
  }

  private async completeGeminiSquadSeason(
    photos: VisionIdentityPhotoInput[],
    seasonLabels: readonly string[],
    signal: AbortSignal,
  ): Promise<string | null> {
    const parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [
      { text: identitySquadSeasonUserPrompt(seasonLabels) },
    ];
    for (const photo of photos) {
      if (photo.role) {
        parts.push({ text: `role: ${photo.role}` });
      }
      parts.push({
        inline_data: {
          mime_type: "image/jpeg",
          data: Buffer.from(photo.bytes).toString("base64"),
        },
      });
    }
    return this.fetchGeminiGenerateContent(parts, signal);
  }

  private async completeGeminiRefinement(
    photos: VisionIdentityPhotoInput[],
    candidates: IdentityRefinementCandidate[],
    signal: AbortSignal,
  ): Promise<string | null> {
    const parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [
      {
        text: `${identityVisionPrompt(
          photos.length,
          identityPhotoFingerprint(photos),
          identityVisionPhotoRoles(photos),
        )}\n\n${identityVisionRefinementUserPrompt(candidates)}`,
      },
    ];

    for (const photo of photos) {
      if (photo.role) {
        parts.push({ text: `role: ${photo.role}` });
      }
      parts.push({
        inline_data: {
          mime_type: "image/jpeg",
          data: Buffer.from(photo.bytes).toString("base64"),
        },
      });
    }

    return this.fetchGeminiGenerateContent(parts, signal);
  }

  private async fetchGeminiGenerateContent(
    parts: GeminiPart[],
    signal: AbortSignal,
  ): Promise<string | null> {
    const reply = await this.postGeminiGenerateContent(parts, signal);
    return reply.ok ? reply.text : null;
  }

  private async postGeminiGenerateContent(
    parts: GeminiPart[],
    signal: AbortSignal,
  ): Promise<ModelReply> {
    const response = await fetchModel(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      },
    );

    if (!response.ok) {
      return { ok: false, status: response.status };
    }

    return { ok: true, text: extractGeminiText(await response.json()) };
  }
}

function identityGeminiParts(photos: VisionIdentityPhotoInput[]): GeminiPart[] {
  const parts: GeminiPart[] = [
    {
      text: identityVisionPrompt(
        photos.length,
        identityPhotoFingerprint(photos),
        identityVisionPhotoRoles(photos),
      ),
    },
  ];
  for (const photo of photos) {
    if (photo.role) {
      parts.push({ text: `role: ${photo.role}` });
    }
    parts.push({
      inline_data: {
        mime_type: "image/jpeg",
        data: Buffer.from(photo.bytes).toString("base64"),
      },
    });
  }
  return parts;
}

function groupingGeminiParts(
  photos: VisionGroupingPhotoInput[],
  priorGroups: GroupingPriorGroup[],
): GeminiPart[] {
  const parts: GeminiPart[] = [{ text: groupingVisionPrompt(photos.length, priorGroups) }];
  for (const photo of photos) {
    parts.push({ text: `photoId: ${photo.photoId}` });
    parts.push({
      inline_data: {
        mime_type: "image/jpeg",
        data: Buffer.from(photo.bytes).toString("base64"),
      },
    });
  }
  return parts;
}

export function createGeminiVisionAdapter(db: Db): VisionAdapter {
  if (resolveVisionTransport() === "noop") {
    return new NoopVisionAdapter();
  }
  return new GeminiVisionAdapter(db);
}
