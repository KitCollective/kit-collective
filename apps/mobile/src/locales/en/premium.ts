import type { Copy } from "../index";

export const premium: Copy["premium"] = {
  name: "KitCollective+",
  benefits: ["Get notified when a jersey you want turns up", "Unlimited photo recognition"],
  sheet: {
    close: "Close",
    restore: "Restore purchase",
    terms: "Terms",
    privacy: "Privacy",
    retry: "Try again",
    continue: "Continue",
    confirmingPurchase: "Confirming the purchase",
    continueWith: (plan: string) => `Continue with ${plan}`,
    storeUnavailable: "The store isn't responding right now.",
    trialWithoutPrice: "The price can't be loaded right now. Nothing is charged automatically.",
  },
  plans: {
    year: "Yearly",
    month: "Monthly",
    saving: (percent: number) => `Save ${percent}%`,
    perYear: (price: string) => `${price} a year`,
    /** Printed after the amount. */
    unit: (currency: string) => `${currency}/mo.`,
    monthUnit: "/mo.",
    monthlyCaption: (price: string) => `${price}/mo.`,
  },
  renewal: {
    periodYear: "a year",
    periodMonth: "a month",
    accountGoogle: "Google Play",
    accountApple: "your Apple account",
    cancelGoogle: "Cancel any time under Subscriptions in Google Play.",
    cancelApple:
      "Cancel at least 24 hours before the period ends under Subscriptions in the App Store.",
    terms: (price: string, period: string, account: string, cancel: string) =>
      `Renews automatically for ${price} ${period} until you cancel. Paid with ${account} when you confirm. ${cancel}`,
  },
  trial: {
    headline: "Your jersey turns up.\nYou get a heads-up.",
    pitch: "KitCollective+ keeps an eye on your wishes and recognizes your photos without limits.",
    priceLine: (price: string) => `Then ${price}/mo. Nothing is charged automatically.`,
    start: (days: number) => `Try free for ${days === 1 ? "1 day" : `${days} days`}`,
  },
  continueWithPlus: "Continue with Plus",
  errors: {
    purchaseUnconfirmed:
      "The purchase couldn't be confirmed. Try again, or choose Restore purchase.",
    restoreFailed: "The purchase couldn't be restored. Try again.",
    nothingToRestore: "There's no active purchase to restore.",
    noPreviousPurchase: "No previous purchase found",
    trialStartFailed: "The trial couldn't start. Try again.",
    webUnavailable: "Purchases are only available in the iOS and Android app.",
  },
  /** The value of the KitCollective+ row on Profile home. */
  status: {
    inactive: "Not active",
    active: "Active",
    lapsed: "Expired",
    trialDaysLeft: (days: number) => `Trial · ${days} ${days === 1 ? "day" : "days"} left`,
  },
  /** The KitCollective+ page. */
  page: {
    trial: "Free trial",
    lapsed: "Expired",
    trialEnds: (date: string) => `Ends ${date}. Nothing is charged.`,
    renews: (date: string) => `Renews ${date}.`,
    ended: (date: string) => `Ended ${date}. Your wishes are saved.`,
    wishesKept: "Your wishes are saved.",
    wishes: "Wishes",
    paused: "Paused",
    inactive: "Not active",
    recognition: "Photo recognition",
    unlimited: "Unlimited",
    limited: "Limited",
    choosePlan: "Choose a plan",
    manage: "Manage subscription",
    restore: "Restore purchase",
    restoreFailed: "Couldn't restore the purchase. Try again.",
    dayAndMonth: (day: number, month: string) => `${month} ${day}`,
    withYear: (dayAndMonth: string, year: number) => `${dayAndMonth}, ${year}`,
  },
};
