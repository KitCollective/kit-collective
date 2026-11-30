import { describe, expect, it } from "vitest";
import { checkMobileWishlistUiEvidence } from "../src/testing/wishlist-ui-evidence";

const logicFixture = `
  export function resolveWishlistEmptyTitle() {}
  export function resolveWishlistSheetTitle() {}
  export function canSaveWishlistEntry() {}
  export function hasWishlistCriterion() {}
  export function buildWishlistWritePayload() {}
  export function seedCriteriaForEdit() {}
  export function manageRowAccessibilityLabel() {}
`;

const testFixture = `
  import { resolveWishlistSheetTitle, canSaveWishlistEntry,
    hasWishlistCriterion, manageRowAccessibilityLabel } from "../src/components/wishlist-sheet-logic";
  Ønske Nyt ønske Rediger ønske
`;

describe("checkMobileWishlistUiEvidence", () => {
  it("passes on the shipped wishlist sheet, logic, tests, and service", () => {
    const violations = checkMobileWishlistUiEvidence();
    expect(violations).toEqual([]);
  });

  it("fails when the empty state gets a body line the lock does not list", () => {
    const violations = checkMobileWishlistUiEvidence({
      sheetSource: '<EmptyState title="Ingen ønsker endnu" body="Tilføj et ønske." />',
    });

    expect(violations.some((v) => v.includes("takes no body line"))).toBe(true);
  });

  it("fails when the wish form picks without the picker overlays", () => {
    const violations = checkMobileWishlistUiEvidence({ formSource: "wishlist-sheet-logic" });

    expect(violations.some((v) => v.includes("SeasonPickerOverlay"))).toBe(true);
    expect(violations.some((v) => v.includes("ClubPickerOverlay"))).toBe(true);
  });

  it("fails when writeToValues mints dummy identity fields", () => {
    const violations = checkMobileWishlistUiEvidence({
      sheetSource: "SeasonPickerOverlay FacetPickerOverlay borderSubtle wishlist-sheet-logic",
      logicExists: true,
      testExists: true,
      logicSource: logicFixture,
      testSource: testFixture,
      serviceSource: `
        private writeToValues(body: WishlistEntryWrite): WishlistRow {
          return { id: "", userId: "", clubId: null, seasonId: null, type: null, size: null };
        }
      `,
    });

    expect(violations.some((v) => v.includes("dummy id/userId"))).toBe(true);
  });
});
