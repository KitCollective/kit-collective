import { CONSENT_TEXT_VERSIONS, type ConsentTextVersionId } from "@kit/domain";
import { renderPlainMail } from "../template/render-2.js";
import type { RenderedMail } from "../template/types.js";

export type NewsletterConfirmMailData = {
  textVersion: ConsentTextVersionId;
  confirmUrl: string;
  privacyUrl: string;
};

/**
 * The confirmation mail of a waitlist signup (`.scratch/waitlist-consent/copy.md`). Every word
 * comes from the consent text version the person was shown, so the mail repeats that text exactly.
 * The copy has no headline, so it is not one of the E-mail 2.0 kinds. It carries no marketing.
 */
export function newsletterConfirmMail(data: NewsletterConfirmMailData): RenderedMail {
  const { consentText, privacyLink, confirmationMail } = CONSENT_TEXT_VERSIONS[data.textVersion];
  return renderPlainMail({
    subject: confirmationMail.subject,
    preheader: confirmationMail.preview,
    paragraphs: [confirmationMail.opening, `${confirmationMail.consentLead} "${consentText}"`],
    button: { label: confirmationMail.buttonLabel, url: data.confirmUrl },
    mutedLine: confirmationMail.closing,
    footerLink: { label: privacyLink.label, url: data.privacyUrl },
  });
}
