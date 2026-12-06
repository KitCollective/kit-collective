/**
 * Every 4:3 flag of `flag-icons` (MIT; see THIRD_PARTY_NOTICES.md), bundled with Admin as files the
 * browser fetches per country when one is shown; no CDN.
 */
const FLAGS: Record<string, string> = import.meta.glob("/node_modules/flag-icons/flags/4x3/*.svg", {
  eager: true,
  query: "?no-inline",
  import: "default",
});

/** The bundled flag of a country by its `iso3166` code (`DK`, `gb-sct`), or null when it has none. */
export function flagUrl(code: string | null | undefined): string | null {
  if (!code) {
    return null;
  }
  // Only the bundled files are keys, so nothing else (`../dk`, `zz`) finds a flag.
  return FLAGS[`/node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`] ?? null;
}

/**
 * A country's flag (docs/design-system.md, Admin 2.0 · 5, Flag): 4:3, 16 × 12 beside text and
 * 32 × 24 as a mark, decorative, and nothing at all when the country has no flag.
 */
export function Flag({ code, size = "text" }: { code: string | null; size?: "text" | "mark" }) {
  const url = flagUrl(code);
  if (!url) {
    return null;
  }
  const mark = size === "mark";
  return (
    <img
      className={mark ? "flag flag--mark" : "flag"}
      src={url}
      alt=""
      aria-hidden="true"
      width={mark ? 32 : 16}
      height={mark ? 24 : 12}
      loading="lazy"
    />
  );
}

/** A country as Admin names it: its flag, then its name, which is what is read. */
export function CountryName({ code, name }: { code: string | null; name: string }) {
  return (
    <span className="country-name">
      <Flag code={code} />
      <span>{name}</span>
    </span>
  );
}
