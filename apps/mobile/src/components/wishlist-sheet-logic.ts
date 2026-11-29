import { type CatalogPickerItem, catalogSideId, type WishlistEntry } from "@kit/api-contract";
import type { JerseySize, KitType } from "@kit/domain";
import { JERSEY_SIZE_LABELS_DA, JERSEY_SIZES, KIT_TYPE_LABELS_DA, KIT_TYPES } from "@kit/domain";

export type WishlistSheetMode = "list" | "create" | "edit";

export type WishlistCriteria = {
  club: CatalogPickerItem | null;
  nationalTeam: CatalogPickerItem | null;
  season: CatalogPickerItem | null;
  type: KitType | null;
  size: JerseySize | null;
};

const EMPTY_CRITERIA: WishlistCriteria = {
  club: null,
  nationalTeam: null,
  season: null,
  type: null,
  size: null,
};

const SHEET_TITLES: Record<WishlistSheetMode, string> = {
  list: "Ønsker",
  create: "Nyt ønske",
  edit: "Rediger ønske",
};

export function resolveWishlistSheetTitle(mode: WishlistSheetMode): string {
  return SHEET_TITLES[mode];
}

export const WISH_FORM_SAVE_LABEL = "Gem ønske";

/** The wish form's own stack screen: no `entryId` makes a new wish, one edits that wish. */
export function wishFormHref(entryId?: string) {
  return { pathname: "/wish" as const, params: entryId ? { entryId } : {} };
}

export type WishFormPickerRow = {
  label: string;
  value: string;
  /** True when nothing is chosen, so the value reads muted. */
  unset: boolean;
  disabled: boolean;
};

export function buildWishFormPickerRows(
  criteria: WishlistCriteria,
): Record<"side" | "season", WishFormPickerRow> {
  const sideLabel = criteria.club?.label ?? criteria.nationalTeam?.label ?? null;
  return {
    side: {
      label: "Klub eller landshold",
      value: sideLabel ?? "Vælg",
      unset: sideLabel === null,
      disabled: false,
    },
    // Seasons are listed per club or national team, so there is nothing to pick without one.
    season: {
      label: "Sæson",
      value: criteria.season?.label ?? "Alle sæsoner",
      unset: criteria.season === null,
      disabled: wishlistSideId(criteria) === null,
    },
  };
}

export type WishChipOption<T extends string> = {
  /** `null` is **Alle**: the facet stays open. */
  value: T | null;
  label: string;
  selected: boolean;
};

function buildChipOptions<T extends string>(
  values: readonly T[],
  labels: Record<T, string>,
  selected: T | null,
): WishChipOption<T>[] {
  return [null, ...values].map((value) => ({
    value,
    label: value === null ? "Alle" : labels[value],
    selected: value === selected,
  }));
}

export function buildWishTypeOptions(selected: KitType | null): WishChipOption<KitType>[] {
  return buildChipOptions(KIT_TYPES, KIT_TYPE_LABELS_DA, selected);
}

export function buildWishSizeOptions(selected: JerseySize | null): WishChipOption<JerseySize>[] {
  return buildChipOptions(JERSEY_SIZES, JERSEY_SIZE_LABELS_DA, selected);
}

/** Puts a saved wish in the list at once, replacing its earlier version if it had one. */
export function upsertWishlistEntry(
  entries: WishlistEntry[],
  saved: WishlistEntry,
): WishlistEntry[] {
  return entries.some((entry) => entry.id === saved.id)
    ? entries.map((entry) => (entry.id === saved.id ? saved : entry))
    : [...entries, saved];
}

export function emptyWishlistCriteria(): WishlistCriteria {
  return { ...EMPTY_CRITERIA };
}

export function wishlistSideId(criteria: WishlistCriteria): string | null {
  return catalogSideId({
    clubId: criteria.club?.id,
    nationalTeamId: criteria.nationalTeam?.id,
  });
}

export function hasWishlistCriterion(criteria: WishlistCriteria): boolean {
  return (
    criteria.club !== null ||
    criteria.nationalTeam !== null ||
    criteria.season !== null ||
    criteria.type !== null
  );
}

export function canSaveWishlistEntry(criteria: WishlistCriteria, saving: boolean): boolean {
  return hasWishlistCriterion(criteria) && !saving;
}

export function buildWishlistWritePayload(criteria: WishlistCriteria): {
  clubId?: string;
  nationalTeamId?: string;
  seasonId?: string;
  type?: KitType;
  size?: JerseySize;
} {
  const payload: {
    clubId?: string;
    nationalTeamId?: string;
    seasonId?: string;
    type?: KitType;
    size?: JerseySize;
  } = {};

  if (criteria.club) {
    payload.clubId = criteria.club.id;
  }
  if (criteria.nationalTeam) {
    payload.nationalTeamId = criteria.nationalTeam.id;
  }
  if (criteria.season) {
    payload.seasonId = criteria.season.id;
  }
  if (criteria.type) {
    payload.type = criteria.type;
  }
  if (criteria.size) {
    payload.size = criteria.size;
  }

  return payload;
}

export function seedCriteriaForEdit(entry: WishlistEntry): WishlistCriteria {
  return {
    club:
      entry.clubId !== null ? { id: entry.clubId, label: entry.clubLabel ?? entry.clubId } : null,
    nationalTeam:
      entry.nationalTeamId !== null
        ? { id: entry.nationalTeamId, label: entry.nationalTeamLabel ?? entry.nationalTeamId }
        : null,
    season:
      entry.seasonId !== null
        ? { id: entry.seasonId, label: entry.seasonLabel ?? entry.seasonId }
        : null,
    type: entry.type,
    size: entry.size,
  };
}

export function applyWishlistSideSelection(
  current: WishlistCriteria,
  side: CatalogPickerItem & { kind?: "club" | "national_team" },
): WishlistCriteria {
  if (side.kind === "national_team") {
    return {
      ...current,
      club: null,
      nationalTeam: { id: side.id, label: side.label },
      season: null,
    };
  }

  return {
    ...current,
    club: { id: side.id, label: side.label },
    nationalTeam: null,
    season: null,
  };
}

export function manageRowAccessibilityLabel(name: string, meta: string): string {
  return `${name}, ${meta}`;
}

export function resolveWishlistEmptyTitle(): string {
  return "Ingen ønsker endnu";
}

export function resolveWishlistEmptyActionLabel(): string {
  return "Nyt ønske";
}

export function resolveWishlistEmptyBody(): string {
  return "Tilføj en ønskerække med klub, landshold, sæson eller type.";
}
