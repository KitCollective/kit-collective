/** Danish collector copy for the welcome screen and the try-it demo. */

/** Set a line at a time: two lines of print in one text sit too far apart. */
export const WELCOME_HEADLINE_LINES = ["Hæng din", "samling op"] as const;
export const WELCOME_BODY = "Tag billeder af trøjerne. Vi finder klub og sæson.";
export const WELCOME_START_LABEL = "Kom i gang";
export const WELCOME_HAVE_ACCOUNT_LABEL = "Jeg har allerede en konto";

export const DEMO_ROW_LABELS = {
  club: "Klub",
  season: "Sæson",
  type: "Type",
} as const;

export const DEMO_EXAMPLE_MARK = "Eksempel, ikke gemt";
export const DEMO_START_LABEL = "Kom i gang";
export const DEMO_ANOTHER_LABEL = "Prøv en anden trøje";

/** Spoken name of a jersey on the rail. */
export function exampleTileLabel(
  clubLabel: string,
  seasonLabel: string,
  typeLabel: string,
): string {
  return `Prøv med ${clubLabel} ${seasonLabel}, ${typeLabel}`;
}
