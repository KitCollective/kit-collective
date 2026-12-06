import { describe, expect, it } from "vitest";
import { type CollectionFilters, NO_COLLECTION_FILTERS } from "@/collection/collection-filter";
import {
  activeFilterChips,
  sortOptions,
  sortPillLabel,
  viewToggle,
} from "@/collection/collection-tool-row-model";

describe("the sort pill", () => {
  it("shows the chosen sort on its face", () => {
    expect(sortPillLabel("newest")).toBe("Nyeste");
    expect(sortPillLabel("oldestSeason")).toBe("Ældste sæson");
    expect(sortPillLabel("sideAZ")).toBe("Hold A–Å");
  });

  it("offers Nyeste, Ældste sæson and Hold A–Å with only the chosen one marked", () => {
    expect(sortOptions("oldestSeason")).toEqual([
      { value: "newest", label: "Nyeste", selected: false },
      { value: "oldestSeason", label: "Ældste sæson", selected: true },
      { value: "sideAZ", label: "Hold A–Å", selected: false },
    ]);
  });
});

describe("active filter chips", () => {
  it("has none without filters", () => {
    expect(activeFilterChips(NO_COLLECTION_FILTERS)).toEqual([]);
  });

  it("shows one chip per active value, in the sheet's group order", () => {
    const filters: CollectionFilters = {
      decades: [2000],
      types: ["home"],
      showOnly: ["openForBids", "signed"],
    };
    expect(activeFilterChips(filters).map((chip) => chip.label)).toEqual([
      "00’erne",
      "Hjemme",
      "Åben for bud",
      "Signeret",
    ]);
  });

  it("removes only its own filter and keeps the rest", () => {
    const filters: CollectionFilters = {
      decades: [],
      types: ["away"],
      showOnly: ["openForBids", "signed"],
    };
    const signed = activeFilterChips(filters).find((chip) => chip.label === "Signeret");
    expect(signed?.without).toEqual({ decades: [], types: ["away"], showOnly: ["openForBids"] });
    expect(signed?.removeLabel).toBe("Fjern filter Signeret");
  });

  it("gives every chip a distinct key", () => {
    const chips = activeFilterChips({ decades: [1990, 2010], types: [], showOnly: [] });
    expect(new Set(chips.map((chip) => chip.key)).size).toBe(2);
  });
});

describe("the view button", () => {
  it("switches Gitter to Stativ and names where it goes", () => {
    expect(viewToggle("grid")).toEqual({
      next: "rail",
      icon: "shirt-outline",
      label: "Vis som Stativ",
    });
  });

  it("switches Stativ back to Gitter", () => {
    expect(viewToggle("rail")).toMatchObject({ next: "grid", label: "Vis som Gitter" });
  });
});
