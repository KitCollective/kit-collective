import type { KitType } from "@kit/domain";
import type { FkaKitCandidate } from "./fka-kit-parser.js";
import type { IssueCode, IssueSeverity } from "./issues.js";
import { identityKey, isKitType, type KitIdentity } from "./kit-identity.js";

/** Hvad registryet allerede ved om URL'en (fra source_url og source_url_match). */
export type ValidationContext = {
  sourceUrlId: string;
  registryExternalId: string;
  match: {
    organizationId: string | null;
    organizationSeasonId: string | null;
    expectedType: KitType | null;
    expectedGkSlot: number | null;
    expectedVariantSlug: string | null;
    expectedOrdinal: number | null;
  } | null;
};

/** Opslag mod masterdata. Implementeres af PgKitResolver; testene bruger en falsk udgave. */
export interface KitResolver {
  organizationByFkaTeam(ref: {
    fkaTeamId: string | null;
    fkaTeamSlug: string | null;
  }): Promise<string | null>;
  seasonByLabel(label: string): Promise<string | null>;
  competitionByFka(ref: {
    fkaId: string | null;
    slug: string | null;
    name: string;
  }): Promise<string | null>;
  manufacturerByFka(ref: { fkaId: string | null; name: string }): Promise<string | null>;
  kitByFkaId(fkaKitId: string): Promise<string | null>;
  kitByIdentity(
    organizationId: string,
    seasonId: string,
    identity: KitIdentity,
  ): Promise<{ kitId: string; fkaIds: string[] } | null>;
}

export type ValidationFinding = {
  code: IssueCode;
  severity: IssueSeverity;
  field?: string;
  message: string;
  details?: Record<string, unknown>;
};

export type ResolvedKit = {
  organizationId: string;
  seasonId: string;
  identity: KitIdentity;
  competitionIds: string[];
  manufacturerId: string | null;
  existingKitId: string | null;
};

export type ValidationResult =
  | { ok: true; findings: ValidationFinding[]; resolved: ResolvedKit }
  | { ok: false; findings: ValidationFinding[] };

function error(
  code: IssueCode,
  message: string,
  field?: string,
  details?: Record<string, unknown>,
) {
  return { code, severity: "error" as const, message, field, details };
}

function warning(
  code: IssueCode,
  message: string,
  field?: string,
  details?: Record<string, unknown>,
) {
  return { code, severity: "warning" as const, message, field, details };
}

/**
 * KitValidator — reglerne, der skal være opfyldt, før en kandidat må skrives i masterdata.
 * Fejl blokerer; advarsler gemmes i fejllisten, men kittet skrives alligevel.
 */
export async function validateKitCandidate(
  candidate: FkaKitCandidate,
  context: ValidationContext,
  resolver: KitResolver,
): Promise<ValidationResult> {
  const findings: ValidationFinding[] = [];

  // 1. Påkrævede felter.
  if (!candidate.fkaKitId) {
    findings.push(error("missing_field", "FKA kit id is missing", "fka_kit_id"));
  }
  if (!candidate.identity) {
    findings.push(error("missing_field", "Kit type could not be determined", "type"));
  }
  if (!candidate.seasonLabel) {
    findings.push(error("missing_field", "Season could not be determined", "season"));
  }
  if (!candidate.teamName && !context.match?.organizationId) {
    findings.push(error("missing_field", "Team is missing on the page", "team"));
  }

  // 2. ID'et skal være det, registryet forventer.
  if (candidate.fkaKitId && candidate.fkaKitId !== context.registryExternalId) {
    findings.push(
      error("id_mismatch", "Page kit id differs from registry", "fka_kit_id", {
        page: candidate.fkaKitId,
        registry: context.registryExternalId,
      }),
    );
  }
  const canonicalId = candidate.canonicalUrl?.match(/-(\d+)\/?$/)?.[1];
  if (canonicalId && String(Number(canonicalId)) !== context.registryExternalId) {
    findings.push(
      error("id_mismatch", "Canonical URL points at another kit id", "canonical_url", {
        canonical: candidate.canonicalUrl,
      }),
    );
  }

  // 3. Type: enum og krydstjek mod sidens tabel.
  const identity = candidate.identity;
  if (identity && !isKitType(identity.type)) {
    findings.push(error("invalid_type", `Kit type ${identity.type} is not allowed`, "type"));
  }
  if (identity && candidate.pageType && candidate.pageType !== identity.type) {
    findings.push(
      error("type_mismatch", "Kit type on page differs from the URL", "type", {
        url: identity.type,
        page: candidate.pageType,
        pageLabel: candidate.pageTypeLabel,
      }),
    );
  }

  // 4. Sæson.
  let seasonId: string | null = null;
  if (candidate.seasonLabel) {
    seasonId = await resolver.seasonByLabel(candidate.seasonLabel);
    if (!seasonId) {
      findings.push(
        error(
          "unknown_season",
          `Season ${candidate.seasonLabel} is not a canonical season`,
          "season",
        ),
      );
    }
    if (candidate.pageSeasonLabel && candidate.pageSeasonLabel !== candidate.seasonLabel) {
      findings.push(
        error("season_mismatch", "Season on page differs from the URL", "season", {
          url: candidate.seasonLabel,
          page: candidate.pageSeasonRaw,
        }),
      );
    }
  }

  // 5. Organisation: fra URL-match (CSV) og/eller sidens hold-ID. Må ikke modsige hinanden.
  const fromTeam = await resolver.organizationByFkaTeam({
    fkaTeamId: candidate.fkaTeamId,
    fkaTeamSlug: candidate.fkaTeamSlug,
  });
  const fromMatch = context.match?.organizationId ?? null;
  if (fromTeam && fromMatch && fromTeam !== fromMatch) {
    findings.push(
      error("organization_conflict", "Page team maps to another organization", "team", {
        fromTeam,
        fromMatch,
        fkaTeamId: candidate.fkaTeamId,
      }),
    );
  }
  const organizationId = fromMatch ?? fromTeam;
  if (!organizationId) {
    findings.push(
      error("unmapped_team", `Team ${candidate.teamName ?? "?"} is not mapped`, "team", {
        teamName: candidate.teamName,
        fkaTeamId: candidate.fkaTeamId,
        fkaTeamSlug: candidate.fkaTeamSlug,
      }),
    );
  }

  // 6. CSV-forventningen.
  const match = context.match;
  if (identity && match?.expectedType && match.expectedType !== identity.type) {
    findings.push(
      error("type_mismatch", "Kit type differs from the CSV expectation", "expected_type", {
        expected: match.expectedType,
        actual: identity.type,
      }),
    );
  }
  if (
    identity &&
    match &&
    match.expectedVariantSlug !== null &&
    (match.expectedVariantSlug !== identity.variantSlug ||
      (match.expectedGkSlot ?? 0) !== identity.gkSlot ||
      (match.expectedOrdinal ?? 1) !== identity.ordinal)
  ) {
    findings.push(
      warning("expected_variant_mismatch", "Variant differs from the CSV expectation", "variant", {
        expected: {
          gkSlot: match.expectedGkSlot,
          variantSlug: match.expectedVariantSlug,
          ordinal: match.expectedOrdinal,
        },
        actual: identity,
      }),
    );
  }

  // 7. Billede.
  if (!candidate.imageUrl) {
    findings.push(error("missing_image", "Kit page has no full-size image", "image"));
  }

  // 8. Konkurrencer og producent: advarsler (blokerer ikke kittet).
  const competitionIds: string[] = [];
  for (const ref of candidate.competitions) {
    const id = await resolver.competitionByFka(ref);
    if (id) {
      if (!competitionIds.includes(id)) {
        competitionIds.push(id);
      }
    } else {
      findings.push(
        warning("unmapped_competition", `Competition ${ref.name} is not mapped`, "competition", {
          name: ref.name,
          fkaId: ref.fkaId,
          slug: ref.slug,
        }),
      );
    }
  }
  let manufacturerId: string | null = null;
  if (candidate.manufacturerName) {
    manufacturerId = await resolver.manufacturerByFka({
      fkaId: candidate.fkaManufacturerId,
      name: candidate.manufacturerName,
    });
    if (!manufacturerId) {
      findings.push(
        warning(
          "unmapped_manufacturer",
          `Manufacturer ${candidate.manufacturerName} is not mapped`,
          "manufacturer",
          { name: candidate.manufacturerName, fkaId: candidate.fkaManufacturerId },
        ),
      );
    }
  }

  // 9. Unik identitet: ingen anden FKA-side må eje samme nøgle.
  let existingKitId: string | null = null;
  if (identity && organizationId && seasonId) {
    const byFka = candidate.fkaKitId ? await resolver.kitByFkaId(candidate.fkaKitId) : null;
    const byIdentity = await resolver.kitByIdentity(organizationId, seasonId, identity);
    const otherFka = byIdentity?.fkaIds.filter((id) => id !== candidate.fkaKitId) ?? [];
    if (byIdentity && otherFka.length > 0) {
      findings.push(
        error("duplicate_key", "Another FKA kit already has this identity", "identity", {
          identity: identityKey(identity),
          kitId: byIdentity.kitId,
          otherFkaIds: otherFka,
        }),
      );
    } else if (byFka && byIdentity && byFka !== byIdentity.kitId) {
      findings.push(
        error("duplicate_key", "Kit would collide with another kit's identity", "identity", {
          identity: identityKey(identity),
          kitId: byIdentity.kitId,
          linkedKitId: byFka,
        }),
      );
    }
    existingKitId = byFka ?? byIdentity?.kitId ?? null;
  }

  if (findings.some((finding) => finding.severity === "error")) {
    return { ok: false, findings };
  }
  return {
    ok: true,
    findings,
    resolved: {
      organizationId: organizationId as string,
      seasonId: seasonId as string,
      identity: identity as KitIdentity,
      competitionIds,
      manufacturerId,
      existingKitId,
    },
  };
}
