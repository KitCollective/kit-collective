import type { VisionMatcherUsage } from "@kit/api-contract";
import { copy } from "@/locales";
import { visionMatcherRemainingToOutOfQuota } from "./confirmVisionQuota";

/**
 * View-model for the Vision row and caption on the capture Chooser (docs/design-system.md →
 * Capture session, Revision 2026-10-09, items 1-2). Pure so the copy and the quota rules are
 * tested without React Native.
 */
export type ChooserVisionModel = {
  /** What the Switch shows. Out of quota it reads off whatever the remembered choice is. */
  switchOn: boolean;
  switchDisabled: boolean;
  /** Hidden for Plus and while the entitlement is unknown. */
  quotaLine: string | null;
  quotaTone: "mono" | "danger";
  helper: string;
  /** Out of quota the helper links to KitCollective+. */
  helperIsLink: boolean;
  caption: string;
};

/** "14. nov" in the collector's own calendar day. */
export function formatRenewalDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const month = copy.capture.chooser.months[date.getMonth()] ?? "";
  return copy.capture.chooser.renewalDate(date.getDate(), month);
}

export function chooserQuotaLine(usage: VisionMatcherUsage): string {
  return copy.capture.chooser.quotaLine(usage.remaining, usage.cap);
}

/** The remembered choice, unless the free allowance is spent. This gates every Vision request. */
export function resolveVisionEnabled(
  remembered: boolean,
  usage: VisionMatcherUsage | null | undefined,
): boolean {
  return remembered && !visionMatcherRemainingToOutOfQuota(usage);
}

export function resolveChooserVision(
  remembered: boolean,
  usage: VisionMatcherUsage | null | undefined,
): ChooserVisionModel {
  const outOfQuota = visionMatcherRemainingToOutOfQuota(usage);
  const switchOn = resolveVisionEnabled(remembered, usage);
  const caption = switchOn ? copy.capture.chooser.captionOn : copy.capture.chooser.captionOff;

  if (!usage || usage.unlimited) {
    return {
      switchOn,
      switchDisabled: false,
      quotaLine: null,
      quotaTone: "mono",
      helper: copy.capture.chooser.helper,
      helperIsLink: false,
      caption,
    };
  }

  if (outOfQuota) {
    const renewal = usage.renewsAt ? formatRenewalDate(usage.renewsAt) : null;
    return {
      switchOn: false,
      switchDisabled: true,
      quotaLine: renewal
        ? copy.capture.chooser.exhaustedUntil(renewal)
        : copy.capture.chooser.exhaustedNoDate,
      quotaTone: "danger",
      helper: copy.capture.chooser.helperUpgrade,
      helperIsLink: true,
      caption,
    };
  }

  return {
    switchOn,
    switchDisabled: false,
    quotaLine: chooserQuotaLine(usage),
    quotaTone: "mono",
    helper: copy.capture.chooser.helper,
    helperIsLink: false,
    caption,
  };
}
