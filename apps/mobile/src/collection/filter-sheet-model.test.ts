import type { CollectionJersey } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { type CollectionFilters, NO_COLLECTION_FILTERS } from "@/collection/collection-filter";
import { activeFilterChips } from "@/collection/collection-tool-row-model";
import { buildCollectionView } from "@/collection/collection-view-model";
import {
  CLOSED_FILTER_SHEET,
  type FilterSheetState,
  filterSheetReducer,
  filterSheetView,
} from "@/collection/filter-sheet-model";

let counter = 0;

function jersey(overrides: Partial<CollectionJersey> = {}): CollectionJersey {
  counter += 1;
  return {
    id: `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`,
    clubId: "club-a",
    nationalTeamId: null,
    seasonId: "season-1",
    countryId: "country-1",
    leagueId: null,
    catalogKitId: null,
    type: "home",
    size: "m",
    condition: 7,
    countryLabel: "Danmark",
    leagueLabel: null,
    clubLabel: "Brøndby IF",
    nationalTeamLabel: null,
    seasonLabel: "2023/24",
    squadPlayers: [],
    photos: [],
    biddingEnabled: false,
    private: false,
    ...overrides,
  };
}

const collection = [
  jersey({ seasonLabel: "1995/96", type: "home" }),
  jersey({ seasonLabel: "1998/99", type: "away", biddingEnabled: true }),
  jersey({ seasonLabel: "2004/05", type: "home", signed: true }),
  jersey({ seasonLabel: "2023/24", type: "gk" }),
];

const applied: CollectionFilters = { ...NO_COLLECTION_FILTERS, types: ["home"] };

function opened(filters: CollectionFilters = applied): FilterSheetState {
  return filterSheetReducer(CLOSED_FILTER_SHEET, { type: "open", applied: filters });
}

describe("the sheet Filtrér", () => {
  it("opens closed, and on open starts its draft from the filters on the grid", () => {
    expect(CLOSED_FILTER_SHEET.open).toBe(false);
    expect(opened()).toEqual({ open: true, draft: applied });
  });

  it("shows Årti, Type and Vis kun with the lock's chips, the applied ones on", () => {
    const view = filterSheetView(collection, opened().draft);
    expect(view.groups.map((group) => group.title)).toEqual(["Årti", "Type", "Vis kun"]);
    expect(view.groups.map((group) => group.options.map((option) => option.label))).toEqual([
      ["90’erne", "00’erne", "10’erne", "20’erne"],
      ["Hjemme", "Ude", "Tredje", "Målmand"],
      ["Åben for bud", "Med spillertryk", "Signeret"],
    ]);
    const type = view.groups[1]?.options ?? [];
    expect(type.filter((option) => option.selected).map((option) => option.label)).toEqual([
      "Hjemme",
    ]);
  });

  it("offers Mangler data once a jersey lacks a season or a side", () => {
    const withGap = [...collection, jersey({ seasonLabel: "" })];
    const showOnly = filterSheetView(withGap, NO_COLLECTION_FILTERS).groups[2]?.options ?? [];
    expect(showOnly.map((option) => option.label)).toContain("Mangler data");
  });

  it("toggles a chip on and off in the draft without touching the grid's filters", () => {
    const on = filterSheetReducer(opened(), {
      type: "toggle",
      choice: { group: "decade", value: 1990 },
    });
    expect(on.draft).toEqual({ ...applied, decades: [1990] });
    expect(applied.decades).toEqual([]);
    const off = filterSheetReducer(on, {
      type: "toggle",
      choice: { group: "decade", value: 1990 },
    });
    expect(off.draft).toEqual(applied);
  });

  it("lets more than one chip in a group be on", () => {
    const both = filterSheetReducer(opened(), {
      type: "toggle",
      choice: { group: "type", value: "gk" },
    });
    expect(both.draft.types).toEqual(["home", "gk"]);
  });

  it("Nulstil empties every group and stays open", () => {
    const busy = filterSheetReducer(
      opened({ decades: [2000], types: ["away"], showOnly: ["signed"] }),
      { type: "reset" },
    );
    expect(busy).toEqual({ open: true, draft: NO_COLLECTION_FILTERS });
  });

  it("only offers Nulstil while a chip is on", () => {
    expect(filterSheetView(collection, applied).canReset).toBe(true);
    expect(filterSheetView(collection, NO_COLLECTION_FILTERS).canReset).toBe(false);
  });

  it("counts live in the button before the tap", () => {
    expect(filterSheetView(collection, NO_COLLECTION_FILTERS).applyLabel).toBe("Vis 4 trøjer");
    expect(filterSheetView(collection, applied).applyLabel).toBe("Vis 2 trøjer");
    const nineties = filterSheetReducer(opened(), {
      type: "toggle",
      choice: { group: "decade", value: 1990 },
    });
    expect(filterSheetView(collection, nineties.draft).applyLabel).toBe("Vis 1 trøje");
    const none = filterSheetReducer(nineties, {
      type: "toggle",
      choice: { group: "showOnly", value: "signed" },
    });
    expect(filterSheetView(collection, none.draft)).toMatchObject({
      count: 0,
      applyLabel: "Vis 0 trøjer",
    });
  });

  it("names each chip and its state for a screen reader", () => {
    const option = filterSheetView(collection, applied).groups[1]?.options[0];
    expect(option).toMatchObject({ label: "Hjemme", selected: true, key: "type-home" });
  });

  it("applying closes the sheet and the grid shows the number the button promised", () => {
    const draft = filterSheetReducer(opened(), {
      type: "toggle",
      choice: { group: "showOnly", value: "signed" },
    }).draft;
    const promised = filterSheetView(collection, draft).count;
    const closed = filterSheetReducer({ open: true, draft }, { type: "close" });
    expect(closed.open).toBe(false);

    const grid = buildCollectionView({ jerseys: collection, filters: draft, sort: "newest" });
    expect(grid.count).toBe(promised);
    expect(activeFilterChips(draft).map((chip) => chip.label)).toEqual(["Hjemme", "Signeret"]);
  });
});
