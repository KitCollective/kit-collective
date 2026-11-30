import { copy } from "@/locales";
import { PurchaseCancelledError } from "@/premium/store-billing";

export type PaywallActionKind = "purchase" | "restore" | "trial";

export type PaywallActivity =
  | { status: "idle" }
  | { status: "busy"; kind: PaywallActionKind }
  | { status: "failed"; kind: PaywallActionKind; message: string };

function failedMessage(kind: PaywallActionKind): string {
  const { errors } = copy.premium;
  return {
    purchase: errors.purchaseUnconfirmed,
    restore: errors.restoreFailed,
    trial: errors.trialStartFailed,
  }[kind];
}

/** The action went through, but Plus is still off. */
function notLiveMessage(kind: PaywallActionKind): string {
  return kind === "restore" ? copy.premium.errors.nothingToRestore : failedMessage(kind);
}

function failureMessage(kind: PaywallActionKind, error: unknown): string {
  const noPreviousPurchase = copy.premium.errors.noPreviousPurchase;
  const nothingToRestore = error instanceof Error && error.message === noPreviousPurchase;
  return nothingToRestore ? noPreviousPurchase : failedMessage(kind);
}

/**
 * Runs one paywall action at a time, so nothing can buy twice. The action answers whether Plus is
 * on afterwards.
 */
export function createPaywallRunner(onChange: (activity: PaywallActivity) => void) {
  // Set before the first await: a second tap arrives before any re-render.
  let running = false;

  return async function run(
    kind: PaywallActionKind,
    action: () => Promise<boolean>,
  ): Promise<void> {
    if (running) {
      return;
    }
    running = true;
    onChange({ status: "busy", kind });
    try {
      const live = await action();
      onChange(
        live ? { status: "idle" } : { status: "failed", kind, message: notLiveMessage(kind) },
      );
    } catch (error) {
      onChange(
        error instanceof PurchaseCancelledError
          ? { status: "idle" }
          : { status: "failed", kind, message: failureMessage(kind, error) },
      );
    } finally {
      running = false;
    }
  };
}
