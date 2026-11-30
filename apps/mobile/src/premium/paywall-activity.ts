import { NO_PURCHASE_TO_RESTORE_MESSAGE } from "@/premium/paywall-offer";
import { TRIAL_START_FAILED_MESSAGE } from "@/premium/start-trial";
import { PurchaseCancelledError } from "@/premium/store-billing";

export type PaywallActionKind = "purchase" | "restore" | "trial";

export type PaywallActivity =
  | { status: "idle" }
  | { status: "busy"; kind: PaywallActionKind }
  | { status: "failed"; kind: PaywallActionKind; message: string };

const FAILURE_MESSAGES: Record<PaywallActionKind, string> = {
  purchase: "Købet kunne ikke bekræftes. Prøv igen, eller vælg Gendan køb.",
  restore: "Købet kunne ikke gendannes. Prøv igen.",
  trial: TRIAL_START_FAILED_MESSAGE,
};

/** The action went through, but Plus is still off. */
const NOT_LIVE_MESSAGES: Record<PaywallActionKind, string> = {
  ...FAILURE_MESSAGES,
  restore: "Der er intet aktivt køb at gendanne.",
};

function failureMessage(kind: PaywallActionKind, error: unknown): string {
  const nothingToRestore =
    error instanceof Error && error.message === NO_PURCHASE_TO_RESTORE_MESSAGE;
  return nothingToRestore ? NO_PURCHASE_TO_RESTORE_MESSAGE : FAILURE_MESSAGES[kind];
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
        live ? { status: "idle" } : { status: "failed", kind, message: NOT_LIVE_MESSAGES[kind] },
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
