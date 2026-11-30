import { OFFER_PRODUCT_IDS } from "@kit/domain";
import type { PaywallActivity } from "@/premium/paywall-activity";
import type { PaywallOfferState } from "@/premium/paywall-offer";
import { PAYWALL_BENEFITS, type PaywallBody } from "@/premium/plus-view-model";

export type PaywallPlanId = "year" | "month";

export type PaywallPlan = {
  id: PaywallPlanId;
  productId: string;
  label: string;
  /** The saving against twelve months, when the store's numbers show one. */
  badge: string | null;
  caption: string | null;
  /** The price per month, printed large with its unit. */
  price: { amount: string; unit: string } | null;
  selected: boolean;
  disabled: boolean;
  accessibilityLabel: string;
};

export type PaywallPrimary = {
  kind: "trial" | "buy" | "reload";
  label: string;
  loading: boolean;
  disabled: boolean;
};

export type PaywallSheetView = {
  /** Listed above the plans; the trial has its pitch instead. */
  benefits: string[];
  pitch: { headline: string; text: string } | null;
  store: "loading" | "ready" | "unavailable" | "web";
  /** Why there are no plans. */
  message: string | null;
  /** Under the trial's button area; null while the price loads. */
  note: string | null;
  plans: PaywallPlan[];
  renewal: string | null;
  error: string | null;
  primary: PaywallPrimary | null;
  restoreDisabled: boolean;
};

export type PaywallSheetInput = {
  body: PaywallBody;
  /** Null while the store has not answered. */
  offer: PaywallOfferState | null;
  storeFailed: boolean;
  selected: PaywallPlanId;
  activity: PaywallActivity;
  platform: string;
};

const STORE_UNAVAILABLE_MESSAGE = "Butikken svarer ikke lige nu.";
const TRIAL_WITHOUT_PRICE = "Prisen kan ikke hentes lige nu. Intet trækkes automatisk.";
const RETRY_LABEL = "Prøv igen";

function formatAmount(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const decimals = Number.isInteger(rounded) ? 0 : 2;
  return new Intl.NumberFormat("da-DK", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(rounded);
}

function monthlyPrice(amount: number | undefined, currency: string | undefined) {
  if (!amount || !currency) {
    return null;
  }
  const unit = currency === "DKK" ? "kr./md." : `${currency}/md.`;
  return { amount: formatAmount(amount), unit };
}

function savingBadge(offer: PaywallOfferState): string | null {
  const { monthAmount, yearAmount } = offer;
  if (!monthAmount || !yearAmount) {
    return null;
  }
  const percent = Math.round((1 - yearAmount / (monthAmount * 12)) * 100);
  return percent > 0 ? `Spar ${percent} %` : null;
}

function buildPlans(
  offer: PaywallOfferState,
  selected: PaywallPlanId,
  disabled: boolean,
): PaywallPlan[] {
  const drafts: Array<Omit<PaywallPlan, "selected" | "disabled" | "accessibilityLabel">> = [];
  if (offer.yearPrice) {
    drafts.push({
      id: "year",
      productId: OFFER_PRODUCT_IDS.year,
      label: "Årlig",
      badge: savingBadge(offer),
      caption: `${offer.yearPrice} om året`,
      price: monthlyPrice(offer.yearAmount && offer.yearAmount / 12, offer.currency),
    });
  }
  if (offer.monthPrice) {
    drafts.push({
      id: "month",
      productId: OFFER_PRODUCT_IDS.month,
      label: "Månedlig",
      badge: null,
      caption: null,
      price: monthlyPrice(offer.monthAmount, offer.currency) ?? {
        amount: offer.monthPrice,
        unit: "/md.",
      },
    });
  }
  // A plan the store does not sell cannot stay chosen.
  const chosen = drafts.some((plan) => plan.id === selected) ? selected : drafts[0]?.id;

  return drafts.map((plan) => ({
    ...plan,
    selected: plan.id === chosen,
    disabled,
    accessibilityLabel: [
      plan.label,
      plan.badge,
      plan.caption,
      plan.price ? `${plan.price.amount} ${plan.price.unit}` : null,
    ]
      .filter(Boolean)
      .join(", "),
  }));
}

function storeStatus(offer: PaywallOfferState | null, failed: boolean): PaywallSheetView["store"] {
  if (!offer) {
    return failed ? "unavailable" : "loading";
  }
  if (!offer.iapAvailable) {
    return offer.webUnavailableMessage ? "web" : "unavailable";
  }
  return offer.monthPrice || offer.yearPrice ? "ready" : "unavailable";
}

/** False once the store has answered or failed, so no placeholder waits for it forever. */
export function isStorePriceLoading(offer: PaywallOfferState | null, failed: boolean): boolean {
  return offer === null && !failed;
}

/** What the stores require beside an auto-renewing subscription. */
function renewalTerms(plan: PaywallPlanId, price: string, platform: string): string {
  const android = platform === "android";
  const period = plan === "year" ? "om året" : "om måneden";
  const account = android ? "Google Play" : "din Apple-konto";
  const cancel = android
    ? "Opsig når som helst under Abonnementer i Google Play."
    : "Opsig senest 24 timer før perioden udløber under Abonnementer i App Store.";
  return `Fornyes automatisk for ${price} ${period}, indtil du opsiger. Betales med ${account}, når du bekræfter. ${cancel}`;
}

export function buildPaywallSheetView(input: PaywallSheetInput): PaywallSheetView {
  const { body, offer, activity } = input;
  const store = storeStatus(offer, input.storeFailed);
  const busy = activity.status === "busy";
  const error = activity.status === "failed" ? activity.message : null;
  const shared = {
    store,
    error,
    // The web has no store to restore from.
    restoreDisabled: busy || store === "web",
  };

  // The trial takes no payment, so it never waits for the store.
  if (body.kind === "trial") {
    const priceUnknown = store === "unavailable" || store === "web";
    return {
      ...shared,
      benefits: [],
      pitch: { headline: body.headline, text: body.pitch },
      message: null,
      note: body.priceLine ?? (priceUnknown ? TRIAL_WITHOUT_PRICE : null),
      plans: [],
      renewal: null,
      primary: {
        kind: "trial",
        label: body.buttonLabel,
        loading: busy && activity.kind === "trial",
        disabled: busy,
      },
    };
  }

  const plans = store === "ready" && offer ? buildPlans(offer, input.selected, busy) : [];
  const chosen = plans.find((plan) => plan.selected);
  const price = chosen?.id === "year" ? offer?.yearPrice : offer?.monthPrice;
  const purchasing = activity.status === "busy" && activity.kind === "purchase";

  const primary = (): PaywallPrimary | null => {
    if (store === "web") {
      return null;
    }
    if (store === "unavailable") {
      return { kind: "reload", label: RETRY_LABEL, loading: false, disabled: busy };
    }
    if (!chosen) {
      return { kind: "buy", label: "Fortsæt", loading: false, disabled: true };
    }
    const label = purchasing
      ? "Bekræfter købet"
      : activity.status === "failed" && activity.kind === "purchase"
        ? RETRY_LABEL
        : `Fortsæt med ${chosen.label.toLocaleLowerCase("da-DK")}`;
    return { kind: "buy", label, loading: purchasing, disabled: busy && !purchasing };
  };

  return {
    ...shared,
    benefits: PAYWALL_BENEFITS,
    pitch: null,
    message:
      store === "web"
        ? (offer?.webUnavailableMessage ?? null)
        : store === "unavailable"
          ? STORE_UNAVAILABLE_MESSAGE
          : null,
    note: null,
    plans,
    renewal: chosen && price ? renewalTerms(chosen.id, price, input.platform) : null,
    primary: primary(),
  };
}
