import { copy } from "@/locales";

type Season = { id: string; label: string };

export type SeasonDecade<T extends Season> = {
  /** First year of the decade, e.g. "2010". */
  key: string;
  label: string;
  seasons: T[];
};

function startYear(label: string): number | null {
  const match = label.match(/\d{4}/);
  return match ? Number(match[0]) : null;
}

/** Season picker tabs (board Tilføj · Vælg sæson): decades and their seasons, newest first. */
export function groupSeasonsByDecade<T extends Season>(seasons: readonly T[]): SeasonDecade<T>[] {
  const byDecade = new Map<number, T[]>();
  for (const season of seasons) {
    const year = startYear(season.label);
    // A label without a year still has to be pickable: it goes last.
    const decade = year === null ? 0 : Math.floor(year / 10) * 10;
    byDecade.set(decade, [...(byDecade.get(decade) ?? []), season]);
  }
  return [...byDecade.entries()]
    .sort(([a], [b]) => b - a)
    .map(([decade, entries]) => ({
      key: String(decade),
      label: decade === 0 ? copy.catalog.season.otherDecade : copy.catalog.season.decade(decade),
      seasons: [...entries].sort((a, b) => b.label.localeCompare(a.label)),
    }));
}

export function initialDecade<T extends Season>(
  decades: readonly SeasonDecade<T>[],
  selectedId: string | null,
): string | null {
  const chosen = decades.find((decade) => decade.seasons.some((s) => s.id === selectedId));
  return (chosen ?? decades[0])?.key ?? null;
}
