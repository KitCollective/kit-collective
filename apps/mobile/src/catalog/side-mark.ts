/** A Club or NationalTeam by its catalog id; at most one of the two is set. */
export type MarkSide = { clubId?: string | null; nationalTeamId?: string | null };

/**
 * Where the API serves the side's mark, or null without a side. A side without a mark answers
 * 404, and the `Crest` then shows the first letter (docs/design-system.md → Marks from data).
 */
export function markPath(side: MarkSide | null | undefined): string | null {
  if (side?.clubId) {
    return `/v1/collection/marks/club/${side.clubId}`;
  }
  if (side?.nationalTeamId) {
    return `/v1/collection/marks/national_team/${side.nationalTeamId}`;
  }
  return null;
}

/** Where the API serves a League's mark; a league without one answers 404 like a side. */
export function leagueMarkPath(leagueId: string | null | undefined): string | null {
  return leagueId ? `/v1/collection/marks/league/${leagueId}` : null;
}

/** The side a catalog picker row stands for; only club and national team rows have a mark. */
export function pickerRowSide(row: { id: string; kind?: "club" | "national_team" }): MarkSide {
  if (row.kind === "club") {
    return { clubId: row.id };
  }
  if (row.kind === "national_team") {
    return { nationalTeamId: row.id };
  }
  return {};
}
