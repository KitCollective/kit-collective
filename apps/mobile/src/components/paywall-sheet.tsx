/**
 * The paywall lives in `@/premium/paywall-sheet`. This path stays so that
 * scripts/check-mobile-paywall-iap.mjs keeps reading a file: without it the ratchet passes unread.
 */
export { PaywallSheet } from "@/premium/paywall-sheet";
