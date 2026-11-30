import { copy } from "@/locales";

/**
 * The one place the legal pages and the support address are set. None of them exists yet, and a
 * row or button that needs one is not drawn until it does.
 */
export const LEGAL_LINKS: { terms: string | null; privacy: string | null } = {
  terms: null,
  privacy: null,
};

export const SUPPORT_EMAIL: string | null = null;

export type LegalRow = { id: "terms" | "privacy"; title: string; url: string };

export function legalRows(links: typeof LEGAL_LINKS = LEGAL_LINKS): LegalRow[] {
  return (["terms", "privacy"] as const).flatMap((id) => {
    const url = links[id];
    return url ? [{ id, title: copy.settings.about[id], url }] : [];
  });
}
