import type { HeadlineKey } from "./headlines.js";

/** The one thing under the rail. The kind of mail decides which. */
export type UnderRail =
  | { kind: "none" }
  /** Jersey mails: the first photo, edge to edge, cropped to fill from the top. */
  | { kind: "photo"; url: string; alt: string }
  /** Code mails: six digits, always live text. */
  | { kind: "code"; code: string }
  /** Text mails 03 (with the label) and 08 (without). */
  | { kind: "largeText"; text: string; label?: string }
  /** Mail 10: the price with one line beside it. */
  | { kind: "price"; price: string; sideLine: string }
  /** Mail 11: a photo the server has already made grey. */
  | { kind: "greyPhoto"; url: string; alt: string };

/** What stands at the right of the jersey row. The caller formats the amount. */
export type JerseyRowRight =
  /** `live`: a bid that is open or accepted (underlined). `declined`: muted, no underline. */
  { kind: "amount"; text: string; state: "live" | "declined" } | { kind: "season"; text: string };

export type JerseyRow = {
  crestUrl?: string;
  /** The club or the national team. */
  name: string;
  /** "type, player, size", comma separated. */
  detail: string;
  right?: JerseyRowRight;
};

/**
 * One 2.0 mail kind: everything that differs between mails. The skeleton lives in the renderer.
 * The headline is a key, never free text. `button` and `mutedLine` are single fields, so a mail
 * cannot carry two of either.
 */
export type Mail2Definition<D> = {
  headline: HeadlineKey;
  subject: (data: D) => string;
  preheader: (data: D) => string;
  supportingLine: (data: D) => string;
  underRail: (data: D) => UnderRail;
  jerseyRow?: (data: D) => JerseyRow;
  button?: { label: string; target: (data: D) => string };
  mutedLine?: (data: D) => string | undefined;
  reasonLine: string | ((data: D) => string);
};
