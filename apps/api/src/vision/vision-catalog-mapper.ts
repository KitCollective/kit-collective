import {
  isDevCatalogFixtureId,
  VISION_CONFIDENCE_SUGGEST,
  type VisionSeasonSuggestion,
} from "@kit/api-contract";
import type { Db } from "@kit/db";
import {
  catalogLabel,
  club,
  kit,
  manufacturer,
  nationalTeam,
  nationalTeamSeason,
  patch,
  player,
  playerClubSeason,
  playerNationalTeamSeason,
  season,
  teamSeason,
} from "@kit/db";
import { Logger } from "@nestjs/common";
import { and, asc, desc, eq, inArray, or, type SQL, type SQLWrapper, sql } from "drizzle-orm";
import type { IdentityVisionHints } from "./identity-vision-prompt.js";
import type { VisionFieldConfidences, VisionInferenceResult } from "./vision.adapter.js";
import {
  combineModelAndMatchConfidence,
  computeOverallConfidence,
  encodeVisionEvalRaw,
} from "./vision-confidence.js";
import {
  CATALOG_KIT_LOCK_CONFIDENCE,
  type CatalogSideKind,
  type CatalogSideMatch,
  catalogClubIdForSave,
  catalogHintSearchNeedles,
  catalogNationalTeamIdForSave,
  collectClubHints,
  compactCatalogHint,
  type ObservableKitHit,
  pickBestCatalogSide,
  pickLockedKit,
  reconcileHintClubWithCareer,
  reconcileHintSeasonWithSquad,
  scoreLabelMatch,
} from "./vision-kit-lock.js";
import {
  catalogCoversFirstLook,
  firmKitType,
  firmSeasonHint,
  isReadSeason,
  nearestSeasonSuggestions,
  type SideKitCandidate,
  uniqueSeasonSuggestions,
} from "./vision-season-match.js";

export type VisionCatalogHints = IdentityVisionHints;

export type VisionMapOptions = {
  amongKitIds?: string[];
};

type PatchMatch = {
  patchId: string;
  score: number;
};

type PlayerMatch = {
  playerId: string;
  playerNumber?: string;
  score: number;
};

type SquadRow = {
  playerId: string;
  squadNumber: number | null;
};

const KIT_HIT_LIMIT = 40;
/** Above the largest side in the catalog (166 kits in December 2026). */
const SIDE_KIT_LIMIT = 250;
const SIDE_LABEL_LIMIT = 40;
const PLAYER_LABEL_LIMIT = 20;
const PATCH_LABEL_LIMIT = 10;
const SQUAD_NUMBER_MATCH_SCORE = 90;

/**
 * Intentional omit cases (QA scoring):
 * - Blank shirt back → VLM omits playerHint/playerNumberHint → no player suggestion.
 * - seasonHint with no teamSeason/nationalTeamSeason row for the scoped side → no seasonId.
 * - Named player/number not on the hinted season, two+ squad seasons remain → omit seasonId.
 * - TeamSeason string match is not kit-lock confidence.
 * - Model per-field confidence below suggest threshold → resolveIdentityJob omits that field,
 *   except hint-only kit type and catalog-mapped playerId may fall back to overall / match score.
 * - Missing manufacturerHint → no observable kit hits → no catalogKitId lock.
 * - Ambiguous manufacturer+sponsor hits → omit catalogKitId until refinement or type/colour lock.
 * - Empty badges[] → decodeIdentityVisionHints drops patchHint.
 */
export class VisionCatalogMapper {
  private readonly logger = new Logger(VisionCatalogMapper.name);

  constructor(private readonly db: Db) {}

  async mapHints(
    hints: VisionCatalogHints,
    options: VisionMapOptions = {},
  ): Promise<VisionInferenceResult | null> {
    const sideMatch = await this.resolveSide(hints);
    let hits = await this.listObservableKitHits(hints, sideMatch);
    let locked = pickLockedKit(hits, {
      amongKitIds: options.amongKitIds,
      sideId: sideMatch?.id,
      seasonHint: hints.seasonHint,
      kitType: hints.kitType,
      colorHint: hints.colorHint,
    });

    let clubId = catalogClubIdForSave(locked, sideMatch);
    const nationalTeamId = catalogNationalTeamIdForSave(locked, sideMatch);
    const playerScope = playerScopeFor(locked, clubId, nationalTeamId, sideMatch);
    const hintSeason =
      locked?.seasonId === undefined
        ? await this.resolveSeasonFromHint(playerScope, hints.seasonHint)
        : null;
    let seasonId = locked?.seasonId ?? hintSeason?.seasonId;
    const playerMatch =
      playerScope || hints.playerHint?.trim()
        ? await this.resolvePlayer(playerScope, seasonId, hints.playerNumberHint, hints.playerHint)
        : null;
    if (!locked && playerMatch && playerScope) {
      const squadSeasonIds = await this.listPlayerSeasonIds(
        playerScope,
        playerMatch.playerId,
        parseSquadNumber(hints.playerNumberHint) ?? parseSquadNumber(playerMatch.playerNumber),
      );
      seasonId = reconcileHintSeasonWithSquad(seasonId, squadSeasonIds);
    }

    const careerClub = await this.applyPlayerCareerClubConstraint({
      hints,
      options,
      playerMatch,
      nationalTeamId,
      clubId,
      seasonId,
      locked,
    });
    clubId = careerClub.clubId;
    seasonId = careerClub.seasonId;
    locked = careerClub.locked;
    hits = careerClub.hits ?? hits;

    const overruled = locked && (await this.lockOverrulesFirstLook(locked, hints)) ? locked : null;
    if (overruled) {
      locked = null;
    }
    const sideScope = playerScopeFor(null, clubId, nationalTeamId, null);
    const firmSeason = firmSeasonHint(hints);
    if (!locked && sideScope && (firmSeason || overruled)) {
      // Squad and career rows may name the read season, never swap it for another.
      seasonId =
        (await this.resolveSeasonFromHint(sideScope, hints.seasonHint))?.seasonId ??
        (await this.careerSeasonId(sideScope, playerMatch?.playerId, firmSeason));
    }
    const seasonSuggestions =
      !seasonId && sideScope && (firmSeason || overruled)
        ? await this.alternativeSeasons(sideScope, playerMatch?.playerId, overruled, hints)
        : [];
    const type = locked?.type ?? hints.kitType;

    const patchMatch = seasonId ? await this.resolvePatch(seasonId, hints.patchHint) : null;

    if (!clubId && !nationalTeamId && !locked && !playerMatch && !patchMatch) {
      if (hints.clubHint || hints.clubHintAlts?.length) {
        return {
          clubHint: collectClubHints(hints)[0],
          kitHitCount: hits.length,
          visionRaw: encodeVisionEvalRaw(hints, hits.length),
          confidences: this.buildConfidences(hints, {}),
        };
      }
      return null;
    }

    return {
      clubId,
      nationalTeamId,
      seasonId,
      catalogKitId: locked?.kitId,
      type,
      playerId: playerMatch?.playerId,
      playerNumber: playerMatch?.playerNumber,
      patchId: patchMatch?.patchId,
      clubHint: hints.clubHint,
      kitHitCount: hits.length,
      seasonSuggestions: seasonSuggestions.length > 0 ? seasonSuggestions : undefined,
      visionRaw: encodeVisionEvalRaw(hints, hits.length, undefined, seasonSuggestions),
      confidences: this.buildConfidences(hints, {
        club: clubId ? clubScoreForMappedClub(sideMatch, locked ?? overruled, clubId) : undefined,
        nationalTeam: nationalTeamId ? clubMatchScore(sideMatch, locked ?? overruled) : undefined,
        kitType: locked ? CATALOG_KIT_LOCK_CONFIDENCE : undefined,
        player: playerMatch?.score,
        badge: patchMatch?.score,
        kitLocked: Boolean(locked),
      }),
    };
  }

  private async applyPlayerCareerClubConstraint(input: {
    hints: VisionCatalogHints;
    options: VisionMapOptions;
    playerMatch: PlayerMatch | null;
    nationalTeamId: string | undefined;
    clubId: string | undefined;
    seasonId: string | undefined;
    locked: ObservableKitHit | null;
  }): Promise<{
    clubId: string | undefined;
    seasonId: string | undefined;
    locked: ObservableKitHit | null;
    hits?: ObservableKitHit[];
  }> {
    const { hints, options, playerMatch, nationalTeamId } = input;
    let { clubId, seasonId, locked } = input;
    if (!playerMatch || playerMatch.score < VISION_CONFIDENCE_SUGGEST || nationalTeamId) {
      return { clubId, seasonId, locked };
    }

    const careerRows = await this.listPlayerClubCareer(playerMatch.playerId);
    const careerClubIds = [...new Set(careerRows.map((row) => row.clubId))];
    const hintedClubId = clubId;
    const reconciled = reconcileHintClubWithCareer(hintedClubId, careerClubIds);
    if (!reconciled.conflict) {
      return { clubId, seasonId, locked };
    }

    this.logger.warn(
      `Vision player-club career conflict: player=${playerMatch.playerId} hintedClub=${hintedClubId ?? "none"}`,
    );

    if (locked && hintedClubId && locked.clubId === hintedClubId) {
      locked = null;
    }
    if (
      seasonId &&
      !careerRows.some((row) => row.seasonId === seasonId && row.clubId !== hintedClubId)
    ) {
      seasonId = undefined;
    }

    clubId = reconciled.clubId;
    if (!clubId) {
      clubId = await this.pickCareerClubFromHints(careerClubIds, hints);
    }

    if (clubId) {
      const seasonsAtClub = careerRows
        .filter((row) => row.clubId === clubId)
        .map((row) => row.seasonId);
      seasonId = reconcileHintSeasonWithSquad(
        seasonId && seasonsAtClub.includes(seasonId) ? seasonId : undefined,
        seasonsAtClub,
      );
    }

    const careerHits = await this.listCareerObservableKitHits(hints, careerClubIds, clubId);
    const remappedLock = pickLockedKit(careerHits, {
      amongKitIds: options.amongKitIds,
      sideId: clubId,
      seasonHint: hints.seasonHint,
      kitType: hints.kitType,
      colorHint: hints.colorHint,
    });
    if (remappedLock) {
      locked = remappedLock;
      clubId = remappedLock.clubId ?? clubId;
      seasonId = remappedLock.seasonId;
    }

    return { clubId, seasonId, locked, hits: careerHits };
  }

  /**
   * A Kit named by manufacturer and sponsor may correct the first look only when
   * the side's catalog covers what was read: the same sponsor spans many eras.
   */
  private async lockOverrulesFirstLook(
    locked: ObservableKitHit,
    hints: VisionCatalogHints,
  ): Promise<boolean> {
    const season = firmSeasonHint(hints);
    const type = firmKitType(hints);
    const otherSeason = Boolean(season && !isReadSeason(locked.seasonLabel, season));
    const otherType = Boolean(type && locked.type !== type);
    const side = playerScopeFor(locked, undefined, undefined, null);
    if (!side || (!otherSeason && !otherType)) {
      return false;
    }
    const covered = catalogCoversFirstLook(await this.listSideKitCandidates(side), hints);
    return (otherSeason && !covered.season) || (otherType && !covered.kitType);
  }

  private async listPlayerSeasons(
    side: { id: string; kind: CatalogSideKind },
    playerId: string,
  ): Promise<VisionSeasonSuggestion[]> {
    const ids = await this.listPlayerSeasonIds(side, playerId);
    if (ids.length === 0) {
      return [];
    }
    return this.db
      .select({ seasonId: season.id, label: season.label })
      .from(season)
      .where(inArray(season.id, ids));
  }

  private async careerSeasonId(
    side: { id: string; kind: CatalogSideKind },
    playerId: string | undefined,
    seasonHint: string | undefined,
  ): Promise<string | undefined> {
    if (!playerId || !seasonHint) {
      return undefined;
    }
    const seasons = await this.listPlayerSeasons(side, playerId);
    return seasons.find((row) => isReadSeason(row.label, seasonHint))?.seasonId;
  }

  /** What the catalog or the career says instead, when the read season has no row. */
  private async alternativeSeasons(
    side: { id: string; kind: CatalogSideKind },
    playerId: string | undefined,
    overruled: ObservableKitHit | null,
    hints: VisionCatalogHints,
  ): Promise<VisionSeasonSuggestion[]> {
    const career = playerId ? await this.listPlayerSeasons(side, playerId) : [];
    const fromKit = overruled
      ? [{ seasonId: overruled.seasonId, label: overruled.seasonLabel }]
      : [];
    return uniqueSeasonSuggestions([
      ...fromKit,
      ...nearestSeasonSuggestions(career, hints.seasonHint),
    ]);
  }

  private async listPlayerClubCareer(
    playerId: string,
  ): Promise<Array<{ clubId: string; seasonId: string }>> {
    return this.db
      .select({
        clubId: playerClubSeason.clubId,
        seasonId: playerClubSeason.seasonId,
      })
      .from(playerClubSeason)
      .where(eq(playerClubSeason.playerId, playerId));
  }

  private async pickCareerClubFromHints(
    careerClubIds: string[],
    hints: VisionCatalogHints,
  ): Promise<string | undefined> {
    if (careerClubIds.length === 0) {
      return undefined;
    }
    const hintTexts = collectClubHints(hints);
    if (hintTexts.length === 0) {
      return undefined;
    }

    const labelRows = await this.db
      .selectDistinct({
        entityId: catalogLabel.entityId,
        text: catalogLabel.text,
      })
      .from(catalogLabel)
      .where(
        and(eq(catalogLabel.entityType, "club"), inArray(catalogLabel.entityId, careerClubIds)),
      );

    const bestByClub = new Map<string, number>();
    for (const row of labelRows) {
      let score = 0;
      for (const hint of hintTexts) {
        score = Math.max(score, scoreLabelMatch(row.text ?? "", hint));
      }
      if (score <= 0) {
        continue;
      }
      const current = bestByClub.get(row.entityId) ?? 0;
      if (score > current) {
        bestByClub.set(row.entityId, score);
      }
    }

    const ranked = [...bestByClub.entries()].sort((left, right) => right[1] - left[1]);
    const best = ranked[0];
    if (!best) {
      return undefined;
    }
    const tied = ranked.filter((entry) => entry[1] === best[1]);
    return tied.length === 1 ? best[0] : undefined;
  }

  private async listCareerObservableKitHits(
    hints: VisionCatalogHints,
    careerClubIds: readonly string[],
    remappedClubId: string | undefined,
  ): Promise<ObservableKitHit[]> {
    const sponsorHint = hints.sponsorHint?.trim();
    const side: CatalogSideMatch | null = remappedClubId
      ? { id: remappedClubId, kind: "club", score: 0 }
      : null;
    const listed = await this.listObservableKitHits(hints, sponsorHint ? null : side);
    return listed.filter((hit) => hit.clubId != null && careerClubIds.includes(hit.clubId));
  }

  async listObservableKitHits(
    hints: VisionCatalogHints,
    sideMatch?: CatalogSideMatch | null,
  ): Promise<ObservableKitHit[]> {
    const manufacturerHint = hints.manufacturerHint?.trim();
    const sponsorHint = hints.sponsorHint?.trim();
    if (!manufacturerHint) {
      return [];
    }
    const side = sideMatch === undefined ? await this.resolveSide(hints) : sideMatch;
    if (!sponsorHint && !side) {
      return [];
    }

    const manufacturerClause = hintMatchSql(catalogLabel.text, [manufacturerHint]);
    if (!manufacturerClause) {
      return [];
    }

    const rows = await this.db
      .select({
        kitId: kit.id,
        clubId: kit.clubId,
        nationalTeamId: kit.nationalTeamId,
        seasonId: kit.seasonId,
        type: kit.type,
        sponsorName: kit.sponsorName,
        manufacturerText: catalogLabel.text,
        seasonLabel: season.label,
        colorNames: kit.colorNames,
      })
      .from(kit)
      .innerJoin(manufacturer, eq(kit.manufacturerId, manufacturer.id))
      .innerJoin(catalogLabel, eq(catalogLabel.entityId, manufacturer.id))
      .innerJoin(season, eq(kit.seasonId, season.id))
      .where(
        and(
          eq(catalogLabel.entityType, "manufacturer"),
          manufacturerClause,
          sponsorHint ? hintMatchSql(kit.sponsorName, [sponsorHint]) : kitSideEquals(side),
        ),
      )
      .limit(KIT_HIT_LIMIT);

    return rows.flatMap((row) => {
      if (scoreLabelMatch(row.manufacturerText ?? "", manufacturerHint) <= 0) {
        return [];
      }
      if (sponsorHint && scoreLabelMatch(row.sponsorName ?? "", sponsorHint) <= 0) {
        return [];
      }
      return [
        {
          kitId: row.kitId,
          clubId: row.clubId,
          nationalTeamId: row.nationalTeamId,
          seasonId: row.seasonId,
          seasonLabel: row.seasonLabel,
          type: row.type,
          manufacturer: row.manufacturerText,
          sponsor: row.sponsorName ?? sponsorHint ?? "",
          colorNames: row.colorNames,
        },
      ];
    });
  }

  /**
   * Every catalog Kit of one side, oldest first, narrowed to the manufacturer on
   * the shirt and to the named player's seasons when either leaves anything.
   */
  async listSideKitCandidates(
    side: { id: string; kind: CatalogSideKind },
    narrow: { manufacturerHint?: string; playerId?: string } = {},
  ): Promise<SideKitCandidate[]> {
    const rows = await this.db
      .select({
        kitId: kit.id,
        clubId: kit.clubId,
        nationalTeamId: kit.nationalTeamId,
        seasonId: kit.seasonId,
        seasonLabel: season.label,
        type: kit.type,
        manufacturerId: kit.manufacturerId,
        sponsorName: kit.sponsorName,
        colorNames: kit.colorNames,
        design: kit.design,
      })
      .from(kit)
      .innerJoin(season, eq(kit.seasonId, season.id))
      .where(kitSideEquals({ ...side, score: 0 }))
      .orderBy(desc(season.startsOn), asc(kit.type), asc(kit.id))
      .limit(SIDE_KIT_LIMIT);
    const names = await this.manufacturerNames(rows.map((row) => row.manufacturerId));
    let candidates: SideKitCandidate[] = rows.reverse().map((row) => ({
      kitId: row.kitId,
      clubId: row.clubId,
      nationalTeamId: row.nationalTeamId,
      seasonId: row.seasonId,
      seasonLabel: row.seasonLabel,
      type: row.type,
      manufacturer: names.get(row.manufacturerId ?? "")?.[0] ?? "",
      sponsor: row.sponsorName ?? "",
      colorNames: row.colorNames,
      design: row.design,
    }));

    const manufacturerHint = narrow.manufacturerHint?.trim();
    if (manufacturerHint) {
      const made = new Set(
        [...names]
          .filter(([, texts]) => texts.some((text) => scoreLabelMatch(text, manufacturerHint) > 0))
          .map(([id]) => id),
      );
      const kitIds = new Set(
        rows.filter((row) => made.has(row.manufacturerId ?? "")).map((row) => row.kitId),
      );
      candidates = narrowed(candidates, (row) => kitIds.has(row.kitId));
    }

    if (narrow.playerId) {
      const seasonIds = new Set(await this.listPlayerSeasonIds(side, narrow.playerId));
      candidates = narrowed(candidates, (row) => seasonIds.has(row.seasonId));
    }
    return candidates;
  }

  /** Every CatalogLabel text per manufacturer, the plain label first. */
  private async manufacturerNames(ids: Array<string | null>): Promise<Map<string, string[]>> {
    const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    const names = new Map<string, string[]>();
    if (wanted.length === 0) {
      return names;
    }
    const rows = await this.db
      .select({
        entityId: catalogLabel.entityId,
        text: catalogLabel.text,
        kind: catalogLabel.kind,
      })
      .from(catalogLabel)
      .where(
        and(eq(catalogLabel.entityType, "manufacturer"), inArray(catalogLabel.entityId, wanted)),
      )
      .orderBy(asc(catalogLabel.locale), asc(catalogLabel.text));
    for (const row of rows) {
      if (!row.text) {
        continue;
      }
      const texts = names.get(row.entityId) ?? [];
      if (row.kind === "label") {
        texts.unshift(row.text);
      } else {
        texts.push(row.text);
      }
      names.set(row.entityId, texts);
    }
    return names;
  }

  /** The side's catalog name, for a prompt. */
  async sideName(side: { id: string; kind: CatalogSideKind }): Promise<string | undefined> {
    const rows = await this.db
      .select({ text: catalogLabel.text, locale: catalogLabel.locale })
      .from(catalogLabel)
      .where(
        and(
          eq(catalogLabel.entityType, side.kind),
          eq(catalogLabel.entityId, side.id),
          eq(catalogLabel.kind, "label"),
        ),
      );
    return (
      rows.find((row) => row.locale === "en")?.text ??
      rows.find((row) => row.locale === "mul")?.text ??
      rows[0]?.text ??
      undefined
    );
  }

  private async resolveSide(hints: VisionCatalogHints): Promise<CatalogSideMatch | null> {
    const hintTexts = collectClubHints(hints);
    const sideClause =
      hintTexts.length > 0 ? hintMatchSql(catalogLabel.text, hintTexts) : undefined;
    if (!sideClause) {
      return null;
    }

    const labelRows = await this.db
      .selectDistinct({
        entityType: catalogLabel.entityType,
        entityId: catalogLabel.entityId,
        text: catalogLabel.text,
        kind: catalogLabel.kind,
      })
      .from(catalogLabel)
      .where(and(inArray(catalogLabel.entityType, ["club", "national_team"]), sideClause))
      .limit(SIDE_LABEL_LIMIT);

    if (labelRows.length === 0) {
      return null;
    }

    const clubIds = idsForEntityType(labelRows, "club").filter((id) => !isDevCatalogFixtureId(id));
    const nationalTeamIds = idsForEntityType(labelRows, "national_team").filter(
      (id) => !isDevCatalogFixtureId(id),
    );
    const [existingClubs, existingNationalTeams] = await Promise.all([
      this.existingIds(club, clubIds),
      this.existingIds(nationalTeam, nationalTeamIds),
    ]);

    return pickBestCatalogSide(
      labelRows,
      hintTexts,
      new Set(existingClubs),
      new Set(existingNationalTeams),
    );
  }

  private async existingIds(
    table: typeof club | typeof nationalTeam,
    ids: string[],
  ): Promise<string[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.db.select({ id: table.id }).from(table).where(inArray(table.id, ids));
    return rows.map((row) => row.id);
  }

  private async resolveSeasonFromHint(
    playerScope: { kind: CatalogSideKind; id: string } | undefined,
    seasonHint?: string,
  ): Promise<{ seasonId: string; score: number } | null> {
    if (!playerScope || !seasonHint?.trim()) {
      return null;
    }

    if (playerScope.kind === "club") {
      const rows = await this.db
        .select({ seasonId: teamSeason.seasonId, label: season.label })
        .from(teamSeason)
        .innerJoin(season, eq(teamSeason.seasonId, season.id))
        .where(eq(teamSeason.clubId, playerScope.id));

      return (
        bestScored(
          rows.map((row) => ({
            seasonId: row.seasonId,
            score: scoreLabelMatch(row.label, seasonHint),
          })),
        ) ?? null
      );
    }

    const rows = await this.db
      .select({ seasonId: nationalTeamSeason.seasonId, label: season.label })
      .from(nationalTeamSeason)
      .innerJoin(season, eq(nationalTeamSeason.seasonId, season.id))
      .where(eq(nationalTeamSeason.nationalTeamId, playerScope.id));

    return (
      bestScored(
        rows.map((row) => ({
          seasonId: row.seasonId,
          score: scoreLabelMatch(row.label, seasonHint),
        })),
      ) ?? null
    );
  }

  private async resolvePlayer(
    playerScope: { kind: CatalogSideKind; id: string } | undefined,
    seasonId: string | undefined,
    numberHint?: string,
    nameHint?: string,
  ): Promise<PlayerMatch | null> {
    const parsedNumber = parseSquadNumber(numberHint);
    const trimmedName = nameHint?.trim() ?? "";
    const namedPlayers = trimmedName ? await this.findNamedPlayers(trimmedName) : [];
    const namedById = new Map(namedPlayers.map((row) => [row.playerId, row]));
    const sideKind = playerScope?.kind;
    const sideId = playerScope?.id;

    if (parsedNumber !== undefined && sideKind && sideId && seasonId) {
      const row = await this.findSquadByNumber(sideKind, sideId, seasonId, parsedNumber);
      if (row && (!trimmedName || namedById.has(row.playerId))) {
        return {
          playerId: row.playerId,
          playerNumber: String(row.squadNumber ?? parsedNumber),
          score: SQUAD_NUMBER_MATCH_SCORE,
        };
      }
    }

    if (!trimmedName) {
      return null;
    }

    if (namedPlayers.length === 0) {
      this.warnPlayerMiss(trimmedName, numberHint, sideKind, seasonId);
      return null;
    }

    const candidateIds = namedPlayers.map((row) => row.playerId);
    if (sideKind && sideId && seasonId) {
      const scopedRows = await this.listSquadByPlayerIds(sideKind, sideId, seasonId, candidateIds);
      const seasonMatch = bestScored(
        scopedRows.map((row) => ({
          playerId: row.playerId,
          playerNumber: row.squadNumber ? String(row.squadNumber) : undefined,
          score: namedById.get(row.playerId)?.score ?? 0,
        })),
      );
      if (seasonMatch) {
        return seasonMatch;
      }
    }

    if (sideKind && sideId) {
      const sideRows = await this.listSquadOnSide(sideKind, sideId, candidateIds);
      const sidePlayerIds = [...new Set(sideRows.map((row) => row.playerId))];
      const uniqueSidePlayerId = sidePlayerIds.length === 1 ? sidePlayerIds[0] : undefined;
      if (uniqueSidePlayerId) {
        return {
          playerId: uniqueSidePlayerId,
          playerNumber: playerNumberFromHintOrSquad(
            parsedNumber,
            sideRows.filter((row) => row.playerId === uniqueSidePlayerId),
          ),
          score: namedById.get(uniqueSidePlayerId)?.score ?? 0,
        };
      }
      if (sidePlayerIds.length > 1) {
        this.warnPlayerMiss(trimmedName, numberHint, sideKind, seasonId);
        return null;
      }
    }

    const uniqueGlobal = namedPlayers.length === 1 ? namedPlayers[0] : undefined;
    if (uniqueGlobal) {
      return {
        playerId: uniqueGlobal.playerId,
        playerNumber: parsedNumber !== undefined ? String(parsedNumber) : undefined,
        score: uniqueGlobal.score,
      };
    }

    this.warnPlayerMiss(trimmedName, numberHint, sideKind, seasonId);
    return null;
  }

  private async findNamedPlayers(
    nameHint: string,
  ): Promise<Array<{ playerId: string; score: number }>> {
    const nameClause = playerHintMatchSql(catalogLabel.text, [nameHint]);
    if (!nameClause) {
      return [];
    }

    const labelRows = await this.db
      .selectDistinct({
        entityId: catalogLabel.entityId,
        text: catalogLabel.text,
      })
      .from(catalogLabel)
      .innerJoin(player, eq(player.id, catalogLabel.entityId))
      .where(and(eq(catalogLabel.entityType, "player"), nameClause))
      .limit(PLAYER_LABEL_LIMIT);

    const bestByPlayer = new Map<string, number>();
    for (const row of labelRows) {
      const score = scoreLabelMatch(row.text ?? "", nameHint);
      if (score <= 0) {
        continue;
      }
      const current = bestByPlayer.get(row.entityId) ?? 0;
      if (score > current) {
        bestByPlayer.set(row.entityId, score);
      }
    }

    return [...bestByPlayer.entries()].map(([playerId, score]) => ({ playerId, score }));
  }

  private warnPlayerMiss(
    nameHint: string,
    numberHint: string | undefined,
    sideKind: CatalogSideKind | undefined,
    seasonId: string | undefined,
  ): void {
    this.logger.warn(
      `Vision player catalog miss: hint=${nameHint} number=${numberHint?.trim() || "none"} side=${sideKind ?? "none"} season=${seasonId ?? "none"}`,
    );
  }

  private async findSquadByNumber(
    sideKind: CatalogSideKind,
    sideId: string,
    seasonId: string,
    squadNumber: number,
  ): Promise<SquadRow | undefined> {
    if (sideKind === "club") {
      const [row] = await this.db
        .select({
          playerId: playerClubSeason.playerId,
          squadNumber: playerClubSeason.squadNumber,
        })
        .from(playerClubSeason)
        .where(
          and(
            eq(playerClubSeason.clubId, sideId),
            eq(playerClubSeason.seasonId, seasonId),
            eq(playerClubSeason.squadNumber, squadNumber),
          ),
        )
        .limit(1);
      return row;
    }

    const [row] = await this.db
      .select({
        playerId: playerNationalTeamSeason.playerId,
        squadNumber: playerNationalTeamSeason.squadNumber,
      })
      .from(playerNationalTeamSeason)
      .where(
        and(
          eq(playerNationalTeamSeason.nationalTeamId, sideId),
          eq(playerNationalTeamSeason.seasonId, seasonId),
          eq(playerNationalTeamSeason.squadNumber, squadNumber),
        ),
      )
      .limit(1);
    return row;
  }

  private async listSquadByPlayerIds(
    sideKind: CatalogSideKind,
    sideId: string,
    seasonId: string,
    playerIds: string[],
  ): Promise<SquadRow[]> {
    if (playerIds.length === 0) {
      return [];
    }
    if (sideKind === "club") {
      return this.db
        .select({
          playerId: playerClubSeason.playerId,
          squadNumber: playerClubSeason.squadNumber,
        })
        .from(playerClubSeason)
        .where(
          and(
            eq(playerClubSeason.clubId, sideId),
            eq(playerClubSeason.seasonId, seasonId),
            inArray(playerClubSeason.playerId, playerIds),
          ),
        );
    }

    return this.db
      .select({
        playerId: playerNationalTeamSeason.playerId,
        squadNumber: playerNationalTeamSeason.squadNumber,
      })
      .from(playerNationalTeamSeason)
      .where(
        and(
          eq(playerNationalTeamSeason.nationalTeamId, sideId),
          eq(playerNationalTeamSeason.seasonId, seasonId),
          inArray(playerNationalTeamSeason.playerId, playerIds),
        ),
      );
  }

  private async listPlayerSeasonIds(
    playerScope: { kind: CatalogSideKind; id: string },
    playerId: string,
    squadNumber?: number,
  ): Promise<string[]> {
    const withNumber = await this.listPlayerSeasonRows(playerScope, playerId, squadNumber);
    if (withNumber.length > 0 || squadNumber === undefined) {
      return [...new Set(withNumber.map((row) => row.seasonId))];
    }
    const unnumbered = await this.listPlayerSeasonRows(playerScope, playerId);
    return [...new Set(unnumbered.map((row) => row.seasonId))];
  }

  private async listPlayerSeasonRows(
    playerScope: { kind: CatalogSideKind; id: string },
    playerId: string,
    squadNumber?: number,
  ): Promise<Array<{ seasonId: string }>> {
    if (playerScope.kind === "club") {
      const filters = [
        eq(playerClubSeason.clubId, playerScope.id),
        eq(playerClubSeason.playerId, playerId),
      ];
      if (squadNumber !== undefined) {
        filters.push(eq(playerClubSeason.squadNumber, squadNumber));
      }
      return this.db
        .select({ seasonId: playerClubSeason.seasonId })
        .from(playerClubSeason)
        .where(and(...filters));
    }

    const filters = [
      eq(playerNationalTeamSeason.nationalTeamId, playerScope.id),
      eq(playerNationalTeamSeason.playerId, playerId),
    ];
    if (squadNumber !== undefined) {
      filters.push(eq(playerNationalTeamSeason.squadNumber, squadNumber));
    }
    return this.db
      .select({ seasonId: playerNationalTeamSeason.seasonId })
      .from(playerNationalTeamSeason)
      .where(and(...filters));
  }

  private async listSquadOnSide(
    sideKind: CatalogSideKind,
    sideId: string,
    playerIds: string[],
  ): Promise<SquadRow[]> {
    if (playerIds.length === 0) {
      return [];
    }
    if (sideKind === "club") {
      return this.db
        .select({
          playerId: playerClubSeason.playerId,
          squadNumber: playerClubSeason.squadNumber,
        })
        .from(playerClubSeason)
        .where(
          and(eq(playerClubSeason.clubId, sideId), inArray(playerClubSeason.playerId, playerIds)),
        );
    }

    return this.db
      .select({
        playerId: playerNationalTeamSeason.playerId,
        squadNumber: playerNationalTeamSeason.squadNumber,
      })
      .from(playerNationalTeamSeason)
      .where(
        and(
          eq(playerNationalTeamSeason.nationalTeamId, sideId),
          inArray(playerNationalTeamSeason.playerId, playerIds),
        ),
      );
  }

  async resolvePatch(seasonId: string, hint?: string): Promise<PatchMatch | null> {
    if (!hint?.trim()) {
      return null;
    }

    const patchClause = hintMatchSql(catalogLabel.text, [hint]);
    if (!patchClause) {
      return null;
    }

    const labelRows = await this.db
      .selectDistinct({
        entityId: catalogLabel.entityId,
        text: catalogLabel.text,
      })
      .from(catalogLabel)
      .innerJoin(patch, eq(patch.id, catalogLabel.entityId))
      .where(and(eq(catalogLabel.entityType, "patch"), eq(patch.seasonId, seasonId), patchClause))
      .limit(PATCH_LABEL_LIMIT);

    return (
      bestScored(
        labelRows.map((row) => ({
          patchId: row.entityId,
          score: scoreLabelMatch(row.text ?? "", hint),
        })),
      ) ?? null
    );
  }

  private buildConfidences(
    hints: IdentityVisionHints,
    match: {
      club?: number;
      nationalTeam?: number;
      season?: number;
      kitType?: number;
      player?: number;
      badge?: number;
      kitLocked?: boolean;
    },
  ): VisionFieldConfidences {
    const fields = hints.fieldConfidence;
    const club = combineModelAndMatchConfidence(fields?.club, match.club);
    const nationalTeam = combineModelAndMatchConfidence(
      fields?.nationalTeam ?? fields?.club,
      match.nationalTeam,
    );
    const season = match.kitLocked
      ? CATALOG_KIT_LOCK_CONFIDENCE
      : combineModelAndMatchConfidence(fields?.season, match.season);
    const kitType = match.kitLocked
      ? CATALOG_KIT_LOCK_CONFIDENCE
      : combineModelAndMatchConfidence(fields?.kitType, match.kitType);
    const player = combineModelAndMatchConfidence(fields?.player, match.player);
    const badge = combineModelAndMatchConfidence(fields?.badge, match.badge);
    const fieldScores = [club, nationalTeam, season, kitType, player, badge].filter(
      (score): score is number => typeof score === "number",
    );
    const overallFromFields =
      fieldScores.length > 0
        ? Math.round(fieldScores.reduce((sum, score) => sum + score, 0) / fieldScores.length)
        : 0;
    const modelOverall = computeOverallConfidence(hints.confidence);

    return {
      overall: modelOverall > 0 ? modelOverall : overallFromFields,
      club,
      nationalTeam,
      season,
      kitType,
      player,
      badge,
    };
  }

  /** Season labels on this player's rows at the club, oldest first. */
  async listPlayerClubSeasonLabels(playerId: string, clubId: string): Promise<string[]> {
    const rows = await this.db
      .select({ label: season.label, startsOn: season.startsOn })
      .from(playerClubSeason)
      .innerJoin(season, eq(playerClubSeason.seasonId, season.id))
      .where(and(eq(playerClubSeason.playerId, playerId), eq(playerClubSeason.clubId, clubId)))
      .orderBy(season.startsOn);
    return [...new Set(rows.map((row) => row.label))];
  }

  async seasonIdForPlayerClubLabel(
    playerId: string,
    clubId: string,
    label: string,
  ): Promise<string | undefined> {
    const wanted = label.trim().toLowerCase();
    const rows = await this.db
      .select({ seasonId: playerClubSeason.seasonId, label: season.label })
      .from(playerClubSeason)
      .innerJoin(season, eq(playerClubSeason.seasonId, season.id))
      .where(and(eq(playerClubSeason.playerId, playerId), eq(playerClubSeason.clubId, clubId)));
    return rows.find((row) => row.label.trim().toLowerCase() === wanted)?.seasonId;
  }
}

/** The matching rows, or all of them when none match: a narrowing never empties the list. */
function narrowed<T>(rows: T[], keep: (row: T) => boolean): T[] {
  const kept = rows.filter(keep);
  return kept.length > 0 ? kept : rows;
}

function kitSideEquals(side: CatalogSideMatch | null): SQL | undefined {
  if (!side) {
    return undefined;
  }
  return side.kind === "club" ? eq(kit.clubId, side.id) : eq(kit.nationalTeamId, side.id);
}

function playerScopeFor(
  locked: ObservableKitHit | null,
  clubId: string | undefined,
  nationalTeamId: string | undefined,
  sideMatch: CatalogSideMatch | null,
): { kind: CatalogSideKind; id: string } | undefined {
  if (locked?.nationalTeamId) {
    return { kind: "national_team", id: locked.nationalTeamId };
  }
  if (locked?.clubId) {
    return { kind: "club", id: locked.clubId };
  }
  if (clubId) {
    return { kind: "club", id: clubId };
  }
  if (nationalTeamId) {
    return { kind: "national_team", id: nationalTeamId };
  }
  if (sideMatch) {
    return { kind: sideMatch.kind, id: sideMatch.id };
  }
  return undefined;
}

function clubMatchScore(
  sideMatch: CatalogSideMatch | null,
  locked: ObservableKitHit | null,
): number | undefined {
  if (sideMatch) {
    return sideMatch.score;
  }
  if (locked?.clubId || locked?.nationalTeamId) {
    return CATALOG_KIT_LOCK_CONFIDENCE;
  }
  return undefined;
}

function clubScoreForMappedClub(
  sideMatch: CatalogSideMatch | null,
  locked: ObservableKitHit | null,
  clubId: string,
): number | undefined {
  if (sideMatch?.kind === "club" && sideMatch.id === clubId) {
    return clubMatchScore(sideMatch, locked);
  }
  return clubMatchScore(null, locked);
}

function idsForEntityType(
  rows: Array<{ entityType: string; entityId: string }>,
  entityType: string,
): string[] {
  return rows.filter((row) => row.entityType === entityType).map((row) => row.entityId);
}

function parseSquadNumber(numberHint?: string): number | undefined {
  if (!numberHint?.trim()) {
    return undefined;
  }
  const parsed = Number.parseInt(numberHint.trim(), 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function playerNumberFromHintOrSquad(
  parsedNumber: number | undefined,
  rows: SquadRow[],
): string | undefined {
  if (parsedNumber !== undefined) {
    return String(parsedNumber);
  }
  const numbers = [
    ...new Set(
      rows.map((row) => row.squadNumber).filter((value): value is number => value != null),
    ),
  ];
  return numbers.length === 1 ? String(numbers[0]) : undefined;
}

function bestScored<T extends { score: number }>(items: T[]): T | undefined {
  return items.filter((row) => row.score > 0).sort((left, right) => right.score - left.score)[0];
}

function hintMatchSql(column: SQLWrapper, hints: string[]): SQL | undefined {
  const needles = [...new Set(hints.flatMap((hint) => catalogHintSearchNeedles(hint)))];
  if (needles.length === 0) {
    return undefined;
  }
  const clauses: SQL[] = needles.map((needle) => sql`${column} ilike ${`%${needle}%`}`);
  const compacts = [
    ...new Set(hints.map((hint) => compactCatalogHint(hint)).filter((value) => value.length >= 3)),
  ];
  for (const compact of compacts) {
    clauses.push(sql`${compactCatalogColumnSql(column)} = ${compact}`);
    clauses.push(sql`${compactCatalogColumnSql(column)} like ${`%${compact}%`}`);
  }
  return or(...clauses);
}

/** Prefix on compact surnames so a one-letter OCR miss still retrieves the CatalogLabel row. */
function playerHintMatchSql(column: SQLWrapper, hints: string[]): SQL | undefined {
  const exact = hintMatchSql(column, hints);
  const prefixes = [
    ...new Set(
      hints
        .map((hint) => compactCatalogHint(hint))
        .filter((compact) => compact.length >= 8)
        .map((compact) => compact.slice(0, 6)),
    ),
  ];
  if (prefixes.length === 0) {
    return exact;
  }
  const prefixClauses = prefixes.map(
    (prefix) => sql`${compactCatalogColumnSql(column)} like ${`${prefix}%`}`,
  );
  return exact ? or(exact, ...prefixClauses) : or(...prefixClauses);
}

/** Same compact as `compactCatalogHint`: NFD + ø→o / æ→ae, then strip non-alphanumerics. */
function compactCatalogColumnSql(column: SQLWrapper): SQL {
  const combiningMarks = "[\u0300-\u036f]";
  const folded = sql`replace(replace(replace(replace(replace(replace(replace(
    regexp_replace(normalize(lower(coalesce(${column}, '')), NFD), ${combiningMarks}, '', 'g'),
    'æ', 'ae'), 'ø', 'o'), 'å', 'a'), 'ä', 'a'), 'ö', 'o'), 'ü', 'u'), 'ß', 'ss')`;
  return sql`regexp_replace(${folded}, '[^a-z0-9]', '', 'g')`;
}
