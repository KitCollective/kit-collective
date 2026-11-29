import type { WishlistEntry } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import {
  applyWishlistSideSelection,
  buildWishFormPickerRows,
  buildWishlistWritePayload,
  buildWishSizeOptions,
  buildWishTypeOptions,
  canSaveWishlistEntry,
  emptyWishlistCriteria,
  hasWishlistCriterion,
  manageRowAccessibilityLabel,
  resolveWishlistEmptyActionLabel,
  resolveWishlistEmptyBody,
  resolveWishlistEmptyTitle,
  resolveWishlistSheetTitle,
  seedCriteriaForEdit,
  upsertWishlistEntry,
  WISH_FORM_SAVE_LABEL,
  wishFormHref,
} from "../src/components/wishlist-sheet-logic";

const UUID = "550e8400-e29b-41d4-a716-446655440000";
const UUID_B = "550e8400-e29b-41d4-a716-446655440001";

const baseEntry = {
  id: UUID,
  name: "F.C. København · 2023/24 · Hjemme · M",
  meta: "F.C. København · 2023/24 · Hjemme · M",
  clubId: UUID,
  clubLabel: "F.C. København",
  nationalTeamId: null,
  nationalTeamLabel: null,
  seasonId: UUID_B,
  seasonLabel: "2023/24",
  type: "home" as const,
  typeLabel: "Hjemme",
  size: "m" as const,
  sizeLabel: "M",
  matches: [],
  matchCount: 0,
  unseenCount: 0,
} satisfies WishlistEntry;

describe("resolveWishlistSheetTitle", () => {
  it("uses locked Ønsker title for list mode", () => {
    expect(resolveWishlistSheetTitle("list")).toBe("Ønsker");
  });

  it("titles the form Nyt ønske or Rediger ønske", () => {
    expect(resolveWishlistSheetTitle("create")).toBe("Nyt ønske");
    expect(resolveWishlistSheetTitle("edit")).toBe("Rediger ønske");
  });
});

describe("wish form", () => {
  it("saves with Gem ønske", () => {
    expect(WISH_FORM_SAVE_LABEL).toBe("Gem ønske");
  });

  it("opens a new wish without params and an existing one by its id", () => {
    expect(wishFormHref()).toEqual({ pathname: "/wish", params: {} });
    expect(wishFormHref(UUID)).toEqual({ pathname: "/wish", params: { entryId: UUID } });
  });
});

describe("buildWishFormPickerRows", () => {
  it("shows both rows from the start, with Sæson closed until a side is chosen", () => {
    expect(buildWishFormPickerRows(emptyWishlistCriteria())).toEqual({
      side: { label: "Klub eller landshold", value: "Vælg", unset: true, disabled: false },
      season: { label: "Sæson", value: "Alle sæsoner", unset: true, disabled: true },
    });
  });

  it("shows the chosen side and season as values", () => {
    expect(buildWishFormPickerRows(seedCriteriaForEdit(baseEntry))).toMatchObject({
      side: { value: "F.C. København", unset: false },
      season: { value: "2023/24", unset: false, disabled: false },
    });
  });

  it("opens Sæson for a national team", () => {
    const rows = buildWishFormPickerRows({
      ...emptyWishlistCriteria(),
      nationalTeam: { id: UUID, label: "Danmark" },
    });
    expect(rows.side.value).toBe("Danmark");
    expect(rows.season.disabled).toBe(false);
  });
});

describe("wish chip options", () => {
  it("puts Alle first and selects it while the facet is open", () => {
    for (const options of [buildWishTypeOptions(null), buildWishSizeOptions(null)]) {
      expect(options[0]).toEqual({ value: null, label: "Alle", selected: true });
      expect(options.filter((option) => option.selected)).toHaveLength(1);
    }
  });

  it("selects exactly the chosen value", () => {
    expect(buildWishTypeOptions("home").filter((option) => option.selected)).toEqual([
      { value: "home", label: "Hjemme", selected: true },
    ]);
    expect(buildWishSizeOptions("m").filter((option) => option.selected)).toEqual([
      { value: "m", label: "M", selected: true },
    ]);
  });
});

describe("upsertWishlistEntry", () => {
  it("adds a new wish last and replaces an edited one in place", () => {
    const other = { ...baseEntry, id: UUID_B };
    expect(upsertWishlistEntry([baseEntry], other)).toEqual([baseEntry, other]);

    const edited = { ...baseEntry, typeLabel: "Ude" };
    expect(upsertWishlistEntry([baseEntry, other], edited)).toEqual([edited, other]);
  });
});

describe("hasWishlistCriterion", () => {
  it("requires at least one of club, national team, season, or type", () => {
    expect(hasWishlistCriterion(emptyWishlistCriteria())).toBe(false);
    expect(
      hasWishlistCriterion({
        ...emptyWishlistCriteria(),
        club: { id: UUID, label: "FCK" },
      }),
    ).toBe(true);
    expect(
      hasWishlistCriterion({
        ...emptyWishlistCriteria(),
        nationalTeam: { id: UUID, label: "Danmark" },
      }),
    ).toBe(true);
    expect(
      hasWishlistCriterion({
        ...emptyWishlistCriteria(),
        size: "m",
      }),
    ).toBe(false);
  });
});

describe("canSaveWishlistEntry", () => {
  it("disables Gem until a criterion is set and while saving", () => {
    expect(canSaveWishlistEntry(emptyWishlistCriteria(), false)).toBe(false);
    expect(
      canSaveWishlistEntry(
        {
          ...emptyWishlistCriteria(),
          type: "home",
        },
        false,
      ),
    ).toBe(true);
    expect(
      canSaveWishlistEntry(
        {
          ...emptyWishlistCriteria(),
          type: "home",
        },
        true,
      ),
    ).toBe(false);
  });
});

describe("buildWishlistWritePayload", () => {
  it("maps selected criteria to contract write shape", () => {
    expect(
      buildWishlistWritePayload({
        club: { id: UUID, label: "FCK" },
        nationalTeam: null,
        season: { id: UUID_B, label: "2023/24" },
        type: "home",
        size: "m",
      }),
    ).toEqual({
      clubId: UUID,
      seasonId: UUID_B,
      type: "home",
      size: "m",
    });
  });

  it("maps a national team side without clubId", () => {
    expect(
      buildWishlistWritePayload({
        club: null,
        nationalTeam: { id: UUID, label: "Danmark" },
        season: null,
        type: null,
        size: null,
      }),
    ).toEqual({
      nationalTeamId: UUID,
    });
  });
});

describe("seedCriteriaForEdit", () => {
  it("seeds form pickers from an existing entry", () => {
    expect(seedCriteriaForEdit(baseEntry)).toEqual({
      club: { id: UUID, label: "F.C. København" },
      nationalTeam: null,
      season: { id: UUID_B, label: "2023/24" },
      type: "home",
      size: "m",
    });
  });
});

describe("applyWishlistSideSelection", () => {
  it("clears the opposite side when picking a national team", () => {
    expect(
      applyWishlistSideSelection(
        {
          club: { id: UUID, label: "FCK" },
          nationalTeam: null,
          season: { id: UUID_B, label: "2023/24" },
          type: null,
          size: null,
        },
        { id: UUID_B, label: "Danmark", kind: "national_team" },
      ),
    ).toEqual({
      club: null,
      nationalTeam: { id: UUID_B, label: "Danmark" },
      season: null,
      type: null,
      size: null,
    });
  });
});

describe("manageRowAccessibilityLabel", () => {
  it("includes auto-name and AND meta for list row manage", () => {
    expect(manageRowAccessibilityLabel(baseEntry.name, baseEntry.meta)).toBe(
      `${baseEntry.name}, ${baseEntry.meta}`,
    );
  });
});

describe("resolveWishlistEmptyTitle", () => {
  it("uses Danish empty collection copy", () => {
    expect(resolveWishlistEmptyTitle()).toBe("Ingen ønsker endnu");
  });
});

describe("resolveWishlistEmptyBody", () => {
  it("uses one-sentence empty collection body copy", () => {
    const body = resolveWishlistEmptyBody();
    expect(body.length).toBeGreaterThan(0);
    expect(body).toMatch(/Tilføj/i);
  });
});

describe("resolveWishlistEmptyActionLabel", () => {
  it("names the empty-state button Nyt ønske", () => {
    expect(resolveWishlistEmptyActionLabel()).toBe("Nyt ønske");
  });
});
