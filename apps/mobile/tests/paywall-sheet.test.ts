import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OFFER_PRODUCT_IDS } from "@kit/domain";
import { describe, expect, it } from "vitest";
import { mapProductPricesById, PAYWALL_PRODUCT_IDS } from "../src/premium/store-billing";

const paywallPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/premium/paywall-sheet.tsx",
);

describe("store billing helpers", () => {
  it("maps localized store prices by Offer product id", () => {
    expect(
      mapProductPricesById([
        { productId: OFFER_PRODUCT_IDS.month, localizedPrice: "29,00 kr." },
        { productId: OFFER_PRODUCT_IDS.year, localizedPrice: "249,00 kr." },
      ]),
    ).toEqual({
      [OFFER_PRODUCT_IDS.month]: "29,00 kr.",
      [OFFER_PRODUCT_IDS.year]: "249,00 kr.",
    });
  });

  it("tracks paywall skus from Offer product ids", () => {
    expect(PAYWALL_PRODUCT_IDS).toEqual([OFFER_PRODUCT_IDS.month, OFFER_PRODUCT_IDS.year]);
  });
});

describe("PaywallSheet", () => {
  it("has one dark button and never a price written in the app", () => {
    const source = readFileSync(paywallPath, "utf8");
    expect(source.match(/variant="primary"/g)).toHaveLength(1);
    expect(source.match(/<Button\b/g)).toHaveLength(4);
    expect(source).not.toMatch(/\d+([.,]\d+)?\s*kr/i);
  });

  it("titles the Sheet KitCollective+ with the benefits and no internal names", () => {
    const source = readFileSync(paywallPath, "utf8");
    expect(source).toContain('title="KitCollective+"');
    expect(source).toContain("view.benefits");
    expect(source).not.toContain("Vision Matcher");
    expect(source).not.toContain("Plus er");
    expect(source).not.toContain('"…"');
    expect(source).not.toMatch(/Premium/);
  });

  it("has a close button, the renewal terms, and Gendan køb, Vilkår and Privatliv as text links", () => {
    const source = readFileSync(paywallPath, "utf8");
    expect(source).toContain('icon="close"');
    expect(source).toContain("view.renewal");
    for (const label of ["Gendan køb", "Vilkår", "Privatliv"]) {
      expect(source).toMatch(new RegExp(`variant="text"\\s+label="${label}"`));
    }
  });
});
