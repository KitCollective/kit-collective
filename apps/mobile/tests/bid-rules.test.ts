import { describe, expect, it } from "vitest";
import {
  adjustedBidAmount,
  bidSentToastMessage,
  normalizeBidAmountInput,
  ownBidRowCopy,
  sendBidButton,
  sendBidButtonLabel,
  sendBidRequest,
} from "../src/search/bid-rules";

describe("bid amount input (KIT-291)", () => {
  it("keeps digits only", () => {
    expect(normalizeBidAmountInput("250")).toBe("250");
    expect(normalizeBidAmountInput("2a5b0")).toBe("250");
  });

  it("allows no decimals: a separator is dropped, never read as a fraction", () => {
    expect(normalizeBidAmountInput("2,5")).toBe("25");
    expect(normalizeBidAmountInput("2.5")).toBe("25");
  });

  it("allows no leading zero", () => {
    expect(normalizeBidAmountInput("0")).toBe("");
    expect(normalizeBidAmountInput("007")).toBe("7");
    expect(normalizeBidAmountInput("100")).toBe("100");
  });

  it("empties on a non-numeric entry", () => {
    expect(normalizeBidAmountInput("abc")).toBe("");
    expect(normalizeBidAmountInput("")).toBe("");
  });
});

describe("send bid button (KIT-291)", () => {
  it("carries the amount when it is above zero", () => {
    expect(sendBidButton("250")).toEqual({ label: "Send bud på 250 kr", disabled: false });
  });

  it("reads plain Send bud and is disabled without an amount", () => {
    expect(sendBidButton("")).toEqual({ label: "Send bud", disabled: true });
    expect(sendBidButton("0")).toEqual({ label: "Send bud", disabled: true });
    expect(sendBidButton("abc")).toEqual({ label: "Send bud", disabled: true });
  });

  it("carries the amount on the label only for a whole kroner amount", () => {
    expect(sendBidButtonLabel("")).toBe("Send bud");
    expect(sendBidButtonLabel("0")).toBe("Send bud");
    expect(sendBidButtonLabel("abc")).toBe("Send bud");
    expect(sendBidButtonLabel("250")).toBe("Send bud på 250 kr");
  });
});

describe("own bid row copy (KIT-291)", () => {
  it("names Dit bud, the amount and Afventer svar", () => {
    expect(ownBidRowCopy(250)).toEqual({
      title: "Dit bud",
      amount: "250 kr",
      status: "Afventer svar",
      accessibilityLabel: "Dit bud, 250 kr, Afventer svar",
    });
  });
});

describe("bid sent toast (KIT-291)", () => {
  it("names the Handle the bid went to", () => {
    expect(bidSentToastMessage("freja_e2e")).toBe("Dit bud er sendt til freja_e2e");
  });
});

describe("bid adjust chips (ticket 40)", () => {
  const large = "1000000";

  it.each([
    ["", null, "50", "100"],
    ["1", null, "51", "101"],
    ["49", null, "99", "149"],
    ["50", null, "100", "150"],
    ["51", "1", "101", "151"],
    [large, "999950", "1000050", "1000100"],
  ])("from %j: minus 50, plus 50, plus 100", (amount, minus, plus, plusMore) => {
    expect(adjustedBidAmount(amount, -50)).toBe(minus);
    expect(adjustedBidAmount(amount, 50)).toBe(plus);
    expect(adjustedBidAmount(amount, 100)).toBe(plusMore);
  });

  it("disables a plus chip rather than printing a number it cannot count", () => {
    expect(adjustedBidAmount(String(Number.MAX_SAFE_INTEGER), 50)).toBeNull();
  });
});

describe("send bid request (ticket 40)", () => {
  it("carries the note, trimmed", () => {
    expect(sendBidRequest("350", "  Kan hente i Aarhus ")).toEqual({
      amountDkk: 350,
      bidNote: "Kan hente i Aarhus",
    });
  });

  it.each(["", "   ", "\n "])("sends no note for %j", (note) => {
    expect(sendBidRequest("350", note)).toEqual({ amountDkk: 350 });
  });
});
