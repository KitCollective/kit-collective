import { describe, expect, it } from "vitest";
import { buildSendBidSummary, sendBidNotice } from "../src/search/send-bid-summary";

const jersey = {
  clubLabel: "OB",
  seasonLabel: "2023/24",
  type: "home",
  size: "m",
  condition: "used",
  playerLabel: null,
  playerNumber: null,
  ownerHandle: "freja_e2e",
} as const;

describe("send bid jersey summary (KIT-291)", () => {
  it("reads the club and season apart, then the type, size and condition", () => {
    expect(buildSendBidSummary(jersey)).toEqual({
      title: "OB",
      season: "2023/24",
      facts: "Hjemme, str. M, brugt",
      byline: "Fra freja_e2e",
    });
  });

  it("leads with the player and number when there is one", () => {
    const summary = buildSendBidSummary({ ...jersey, playerLabel: "Haaland", playerNumber: "9" });

    expect(summary.facts).toBe("Haaland 9, str. M, brugt");
  });
});

describe("the line above the Send bud button", () => {
  it("says where the Bud goes and that it is not a purchase", () => {
    expect(sendBidNotice({ ownerHandle: "mads_k", error: null })).toEqual({
      text: "mads_k får dit bud i Indbakke. Det er ikke et køb.",
      failed: false,
    });
  });

  it("is replaced by what went wrong after a failed send", () => {
    expect(sendBidNotice({ ownerHandle: "mads_k", error: "Buddet kunne ikke sendes." })).toEqual({
      text: "Buddet kunne ikke sendes.",
      failed: true,
    });
  });
});
