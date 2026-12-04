import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

describe("Admin Master Data chrome (Admin 2.0, ticket 47)", () => {
  it("is the shared data table with views, flags and marks, not the old tabs and Filters sheet", () => {
    const page = readFileSync(join(here, "MasterDataPage.tsx"), "utf8");
    const app = readFileSync(join(here, "../AdminRoutes.tsx"), "utf8");

    expect(page).toContain("<DataTable");
    expect(page).toContain("<Segmented");
    expect(page).toContain("CountryName");
    expect(page).toContain("CatalogMark");
    expect(page).toContain("row.markPath");
    expect(page).not.toContain("toolbar-tabs");
    expect(page).not.toContain("FiltersSheet");
    expect(page).not.toContain("<table");

    const mark = readFileSync(join(here, "../components/CatalogMark.tsx"), "utf8");
    expect(mark).toContain("monogram-slot");
    expect(mark).toContain("monogram-slot--lg");
    expect(mark).not.toMatch(/<AuthenticatedImage[^>]*className="monogram-slot"/);

    expect(app).toContain('<MasterDataPage key="club" table="club" />');
    expect(app).toContain('<MasterDataPage key="league" table="league" />');
    expect(app).toContain('<MasterDataPage key="player" table="player" />');
    expect(app).toContain("/stamdata/leagues/:leagueId");
    expect(app).toContain("/stamdata/players/:playerId");
  });
});
