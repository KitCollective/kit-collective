import type { IapPlatform } from "@kit/api-contract";
import { OFFER_PRODUCT_IDS } from "@kit/domain";

export type StoreProductPrice = {
  productId: string;
  localizedPrice: string;
  /** The price as a number in `currency`, when the store gives one. */
  amount?: number;
  currency?: string;
};

/** The Collector closed the store's own sheet; nothing failed. */
export class PurchaseCancelledError extends Error {
  constructor() {
    super("Purchase cancelled");
    this.name = "PurchaseCancelledError";
  }
}

export function purchaseFailure(error: { code?: string; message: string }): Error {
  return error.code === "user-cancelled" ? new PurchaseCancelledError() : new Error(error.message);
}

export type StorePurchaseResult = {
  token: string;
  platform: IapPlatform;
  productId: string;
};

export type StoreBillingClient = {
  readonly iapAvailable: boolean;
  fetchProductPrices(productIds: readonly string[]): Promise<StoreProductPrice[]>;
  purchaseProduct(productId: string): Promise<StorePurchaseResult>;
  restorePurchases(): Promise<StorePurchaseResult | null>;
};

export const PAYWALL_PRODUCT_IDS = [OFFER_PRODUCT_IDS.month, OFFER_PRODUCT_IDS.year] as const;

export function mapProductPricesById(prices: readonly StoreProductPrice[]): Record<string, string> {
  return Object.fromEntries(prices.map((price) => [price.productId, price.localizedPrice]));
}
