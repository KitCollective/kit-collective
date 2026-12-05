/**
 * Normalizes a season text ("2010-11", "2010/11", "2010/2011" or "2010") to the canonical label
 * ("2010/11" or "2010"). Returns undefined for an unknown format.
 */
export function canonicalSeasonLabel(raw: string | null | undefined): string | undefined {
  if (!raw) {
    return undefined;
  }
  const value = raw.trim();
  const split = value.match(/^((?:18|19|20)\d{2})\s*[-/–]\s*(\d{2}|\d{4})$/);
  if (split?.[1] && split[2]) {
    const start = Number(split[1]);
    const endTwo = split[2].slice(-2);
    const expected = String((start + 1) % 100).padStart(2, "0");
    if (endTwo !== expected) {
      return undefined;
    }
    return `${split[1]}/${endTwo}`;
  }
  const single = value.match(/^((?:18|19|20)\d{2})$/);
  return single?.[1];
}
