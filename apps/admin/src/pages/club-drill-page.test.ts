import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

describe("Admin club drill honours", () => {
  it("lists Honours with catalog marks and hides the season picker on that tab", () => {
    const page = readFileSync(join(here, "ClubDrillPage.tsx"), "utf8");

    expect(page).toContain("Honours");
    expect(page).toContain("No honours");
    expect(page).toContain("row.markPath");
    expect(page).toContain('tab === "honours" ? null');
    expect(page).not.toContain("tmLogoUrl");
  });

  it("is a record page: a large crest in the header, Current league first in the rail, and groups the squad", () => {
    // Ticket 47: the identity strip became the record layout (header, main column, right rail).
    const page = readFileSync(join(here, "ClubDrillPage.tsx"), "utf8");

    expect(page).toContain("<RecordPage");
    expect(page).toContain('size="lg"');
    expect(page).toContain("details={routedClub ? clubDetails(routedClub, website) : []}");
    expect(page.indexOf('label: "Current league"')).toBeLessThan(page.indexOf('label: "Country"'));
    expect(page).toContain("groupSquadPlayers");

    const squad = readFileSync(join(here, "club-drill-squad.ts"), "utf8");
    expect(squad).toContain("Goalkeepers");
    expect(squad).toContain("Defenders");
    expect(squad).toContain("Midfielders");
    expect(squad).toContain("Attackers");
  });

  it("keeps Fetch kits beside Season, and the empty primary only on No jerseys", () => {
    const page = readFileSync(join(here, "ClubDrillPage.tsx"), "utf8");

    expect(page).toContain("Fetch kits");
    expect(page).toContain("/kits/fetch");
    // Players, Jerseys and Honours are views of the club: the Segmented control (Admin 2.0).
    expect(page).toContain('<Segmented\n          label="Club records"');
    expect(page).not.toContain("chip-group");
    expect(page).not.toContain("top-tab");
    expect(page).not.toContain('className="btn btn-secondary"');
    expect(page).toContain("prefetchAuthenticatedBlobs");
    expect(page).toContain("jersey.variantCount");
    expect(page).not.toContain("Loading…");
    expect(page).not.toContain("+ New");

    const honoursEmpty = page.indexOf("No honours");
    const playersEmpty = page.indexOf("No players");
    const jerseysEmpty = page.indexOf("No jerseys");
    expect(honoursEmpty).toBeGreaterThan(-1);
    expect(playersEmpty).toBeGreaterThan(-1);
    expect(jerseysEmpty).toBeGreaterThan(-1);
    expect(page.slice(honoursEmpty, honoursEmpty + 280)).not.toContain("Fetch kits");
    expect(page.slice(playersEmpty, jerseysEmpty)).not.toContain("Fetch kits");
    expect(page.slice(jerseysEmpty, jerseysEmpty + 900)).toContain("Fetch kits");
  });
});
