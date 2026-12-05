import { describe, expect, it } from "vitest";
import { legacyAddress, PLACE_GROUPS, PLACES, placeFor } from "./places.js";

/** Every place in the rail, and where the old addresses now live (ticket 41). */
describe("Admin places", () => {
  it("names each place in the lock's groups and order, and nothing that does not exist yet", () => {
    expect(PLACE_GROUPS).toEqual(["Moderation", "Collectors", "Catalog", "System"]);
    expect(PLACES.map((place) => [place.group, place.label, place.path])).toEqual([
      ["Moderation", "Reports", "/reports"],
      ["Moderation", "Conversations", "/conversations"],
      ["Collectors", "Collectors", "/collectors"],
      ["Collectors", "Jerseys", "/jerseys"],
      ["Collectors", "Offer", "/offer"],
      ["Catalog", "Clubs and teams", "/clubs"],
      ["Catalog", "Competitions", "/competitions"],
      ["Catalog", "Players", "/players"],
      ["Catalog", "Vision Matcher", "/vision"],
      ["Catalog", "Ingest", "/ingest"],
      ["System", "Security", "/security"],
      ["System", "Audit log", "/audit"],
    ]);
  });

  it.each([
    ["/reports", "Reports"],
    ["/collectors/reports/r1", "Reports"],
    ["/conversations", "Conversations"],
    ["/collectors/conversations/c1", "Conversations"],
    ["/collectors", "Collectors"],
    ["/collectors/u1", "Collectors"],
    ["/collectors/u1/jerseys/j1", "Collectors"],
    ["/jerseys", "Jerseys"],
    ["/offer", "Offer"],
    ["/clubs", "Clubs and teams"],
    ["/stamdata/clubs/c1", "Clubs and teams"],
    ["/stamdata/club-seasons/c1/s1", "Clubs and teams"],
    ["/stamdata/kits/k1", "Clubs and teams"],
    ["/stamdata/seasons/s1", "Clubs and teams"],
    ["/competitions", "Competitions"],
    ["/stamdata/leagues/l1", "Competitions"],
    ["/players", "Players"],
    ["/stamdata/players/p1", "Players"],
    ["/vision", "Vision Matcher"],
    ["/ingest", "Ingest"],
    ["/ingest/jobs/j1", "Ingest"],
    ["/ingest/coverage/o1", "Ingest"],
    ["/security", "Security"],
    ["/audit", "Audit log"],
  ])("marks %s as %s", (pathname, label) => {
    expect(placeFor(pathname)?.label).toBe(label);
  });

  it("marks no place on a page that is not one", () => {
    expect(placeFor("/account")).toBeUndefined();
    expect(placeFor("/reportsx")).toBeUndefined();
  });

  it.each([
    ["/stamdata", "", "/clubs"],
    ["/stamdata", "?table=club&q=celtic", "/clubs?q=celtic"],
    ["/stamdata", "?table=league&page=2", "/competitions?page=2"],
    ["/stamdata", "?table=player", "/players"],
    // The filters' old names become the shared table's (ticket 47).
    ["/stamdata", "?table=player&countryIds=a,b&leagueIds=c", "/players?country=a%2Cb&league=c"],
    ["/collectors", "?table=reports&page=3", "/reports?page=3"],
    ["/collectors", "?table=conversations&q=anna", "/conversations?q=anna"],
    ["/collectors", "?table=jersey", "/jerseys"],
    ["/collectors", "?table=audit&audit_actor=someone", "/audit?audit_actor=someone"],
    ["/collectors", "?table=vision-labels&class=correct", "/vision?class=correct"],
    // Proposals is the Vision Matcher's second view (ticket 48).
    ["/collectors", "?table=vision-improve", "/vision?view=proposals"],
    ["/collectors", "?table=auth-events", "/security"],
    ["/collectors", "?table=auth-security", "/security?view=detections"],
    ["/collectors", "?table=auth-security&page=2", "/security?page=2&view=detections"],
    ["/collectors/offers", "", "/offer"],
  ])("sends %s%s to %s", (pathname, search, address) => {
    expect(legacyAddress(pathname, search)).toBe(address);
  });

  it("leaves an address that is already a place's own", () => {
    expect(legacyAddress("/collectors", "")).toBeNull();
    expect(legacyAddress("/collectors", "?table=user&page=2")).toBe("/collectors?page=2");
    expect(legacyAddress("/collectors", "?q=anna")).toBeNull();
    expect(legacyAddress("/collectors/u1", "")).toBeNull();
    expect(legacyAddress("/reports", "?page=2")).toBeNull();
  });
});
