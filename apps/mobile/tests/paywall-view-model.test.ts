import { OFFER_PRODUCT_IDS } from "@kit/domain";
import { describe, expect, it } from "vitest";
import type { PaywallOfferState } from "../src/premium/paywall-offer";
import {
  buildPaywallSheetView,
  isStorePriceLoading,
  type PaywallSheetInput,
} from "../src/premium/paywall-view-model";

const offer: PaywallOfferState = {
  iapAvailable: true,
  webUnavailableMessage: null,
  monthPrice: "39,00 kr.",
  yearPrice: "349,00 kr.",
  monthAmount: 39,
  yearAmount: 349,
  currency: "DKK",
};

const view = (overrides: Partial<PaywallSheetInput> = {}) =>
  buildPaywallSheetView({
    body: { kind: "buy" },
    offer,
    storeFailed: false,
    selected: "year",
    activity: { status: "idle" },
    platform: "ios",
    ...overrides,
  });

const trialBody = {
  kind: "trial" as const,
  headline: "Din trøje dukker op.",
  pitch: "Vi holder øje.",
  priceLine: "Derefter 39,00 kr./md. Intet trækkes automatisk.",
  buttonLabel: "Prøv gratis i 3 dage",
};

describe("plans", () => {
  it("lists the year first with its saving and monthly price from the store", () => {
    const [year, month] = view().plans;
    expect(year).toMatchObject({
      id: "year",
      productId: OFFER_PRODUCT_IDS.year,
      label: "Årlig",
      badge: "Spar 25 %",
      caption: "349,00 kr. om året",
      price: { amount: "29,08", unit: "kr./md." },
      selected: true,
    });
    expect(month).toMatchObject({
      id: "month",
      productId: OFFER_PRODUCT_IDS.month,
      label: "Månedlig",
      badge: null,
      caption: null,
      price: { amount: "39", unit: "kr./md." },
      selected: false,
    });
    expect(year?.accessibilityLabel).toBe("Årlig, Spar 25 %, 349,00 kr. om året, 29,08 kr./md.");
  });

  it("shows the store's own price string when the store gives no number", () => {
    const [year, month] = view({
      offer: { ...offer, monthAmount: undefined, yearAmount: undefined },
    }).plans;
    expect(year).toMatchObject({ badge: null, price: null, caption: "349,00 kr. om året" });
    expect(month?.price).toEqual({ amount: "39,00 kr.", unit: "/md." });
  });

  it("claims no saving when the year is not cheaper", () => {
    expect(view({ offer: { ...offer, yearAmount: 480 } }).plans[0]?.badge).toBeNull();
  });

  it("offers only what the store sells", () => {
    const only = view({ offer: { ...offer, yearPrice: null, yearAmount: undefined } });
    expect(only.plans.map((plan) => plan.id)).toEqual(["month"]);
    expect(only.plans[0]?.selected).toBe(true);
    expect(only.primary?.label).toBe("Fortsæt med månedlig");
  });
});

describe("one button buys", () => {
  it("names the selected plan", () => {
    expect(view().primary).toEqual({
      kind: "buy",
      label: "Fortsæt med årlig",
      loading: false,
      disabled: false,
    });
    expect(view({ selected: "month" }).primary?.label).toBe("Fortsæt med månedlig");
  });

  it("starts the trial, with no plan to choose", () => {
    const trial = view({ body: trialBody });
    expect(trial.plans).toEqual([]);
    expect(trial.primary).toMatchObject({ kind: "trial", label: "Prøv gratis i 3 dage" });
    expect(trial.pitch).toEqual({ headline: trialBody.headline, text: trialBody.pitch });
    // The headline says it; the benefit list belongs to the buy body.
    expect(trial.benefits).toEqual([]);
    expect(view().benefits).toHaveLength(2);
    expect(view().pitch).toBeNull();
    expect(trial.note).toBe(trialBody.priceLine);
    expect(trial.renewal).toBeNull();
  });
});

describe("price loading and store unavailable", () => {
  it("holds the plans' place and cannot buy while the store has not answered", () => {
    const loading = view({ offer: null });
    expect(loading.store).toBe("loading");
    expect(loading.plans).toEqual([]);
    expect(loading.primary).toMatchObject({ disabled: true, label: "Fortsæt" });
    expect(loading.renewal).toBeNull();
  });

  it("says the store does not answer and asks it again", () => {
    for (const unavailable of [
      view({ offer: null, storeFailed: true }),
      view({ offer: { ...offer, monthPrice: null, yearPrice: null } }),
    ]) {
      expect(unavailable.store).toBe("unavailable");
      expect(unavailable.message).toBe("Butikken svarer ikke lige nu.");
      expect(unavailable.primary).toEqual({
        kind: "reload",
        label: "Prøv igen",
        loading: false,
        disabled: false,
      });
    }
  });

  it("says purchases happen in the app on the web, with nothing to press", () => {
    const web = view({
      offer: {
        iapAvailable: false,
        webUnavailableMessage: "Køb er kun tilgængelig i iOS- og Android-appen.",
        monthPrice: null,
        yearPrice: null,
      },
    });
    expect(web.message).toBe("Køb er kun tilgængelig i iOS- og Android-appen.");
    expect(web.primary).toBeNull();
    expect(web.restoreDisabled).toBe(true);
  });

  it("still starts the trial without a price, and says why there is none", () => {
    const trial = view({
      body: { ...trialBody, priceLine: null },
      offer: null,
      storeFailed: true,
    });
    expect(trial.note).toBe("Prisen kan ikke hentes lige nu. Intet trækkes automatisk.");
    expect(trial.primary).toMatchObject({ kind: "trial", disabled: false });
  });

  it("holds the trial's price line while the price loads", () => {
    expect(view({ body: { ...trialBody, priceLine: null }, offer: null }).note).toBeNull();
  });
});

describe("isStorePriceLoading", () => {
  it("is true only until the store has answered or failed", () => {
    expect(isStorePriceLoading(null, false)).toBe(true);
    expect(isStorePriceLoading(null, true)).toBe(false);
    expect(isStorePriceLoading(offer, false)).toBe(false);
    // An answer without a price is still an answer: nothing more is coming.
    expect(isStorePriceLoading({ ...offer, monthPrice: null }, false)).toBe(false);
  });
});

describe("renewal terms", () => {
  it("states price, period, charge and how to cancel for the selected plan", () => {
    expect(view().renewal).toBe(
      "Fornyes automatisk for 349,00 kr. om året, indtil du opsiger. Betales med din Apple-konto, når du bekræfter. Opsig senest 24 timer før perioden udløber under Abonnementer i App Store.",
    );
    expect(view({ selected: "month", platform: "android" }).renewal).toBe(
      "Fornyes automatisk for 39,00 kr. om måneden, indtil du opsiger. Betales med Google Play, når du bekræfter. Opsig når som helst under Abonnementer i Google Play.",
    );
  });
});

describe("progress and failure", () => {
  it("locks buying and restoring while a purchase is in progress", () => {
    const busy = view({ activity: { status: "busy", kind: "purchase" } });
    expect(busy.primary).toMatchObject({ label: "Bekræfter købet", loading: true });
    expect(busy.restoreDisabled).toBe(true);
    expect(busy.plans.every((plan) => plan.disabled)).toBe(true);
  });

  it("locks the button while purchases are being restored", () => {
    const busy = view({ activity: { status: "busy", kind: "restore" } });
    expect(busy.primary).toMatchObject({ disabled: true, loading: false });
    expect(busy.restoreDisabled).toBe(true);
  });

  it("shows why a purchase failed and offers it again", () => {
    const failed = view({
      activity: { status: "failed", kind: "purchase", message: "Købet kunne ikke bekræftes." },
    });
    expect(failed.error).toBe("Købet kunne ikke bekræftes.");
    expect(failed.primary).toMatchObject({ kind: "buy", label: "Prøv igen", disabled: false });
    expect(failed.restoreDisabled).toBe(false);
  });

  it("keeps the button's own label after a failed restore", () => {
    const failed = view({
      activity: { status: "failed", kind: "restore", message: "Ingen tidligere køb fundet" },
    });
    expect(failed.primary?.label).toBe("Fortsæt med årlig");
  });
});
