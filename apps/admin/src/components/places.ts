/**
 * The places in the Admin 2.0 rail (docs/design-system.md, Revision 2026-12-04), in their groups
 * and order, and where the addresses of the old two-place shell now live (ticket 41). A place joins
 * this list when the milestone that builds it lands; there is no entry for a place that does not
 * exist yet.
 */

export const PLACE_GROUPS = ["Moderation", "Collectors", "Catalog", "System"] as const;
export type PlaceGroup = (typeof PLACE_GROUPS)[number];

export type Place = {
  label: string;
  path: string;
  group: PlaceGroup;
  /** Drill pages that belong to this place, besides its own address. */
  drills: readonly string[];
};

export const PLACES: readonly Place[] = [
  { label: "Reports", path: "/reports", group: "Moderation", drills: ["/collectors/reports/"] },
  {
    label: "Conversations",
    path: "/conversations",
    group: "Moderation",
    drills: ["/collectors/conversations/"],
  },
  { label: "Collectors", path: "/collectors", group: "Collectors", drills: ["/collectors/"] },
  { label: "Jerseys", path: "/jerseys", group: "Collectors", drills: [] },
  { label: "Offer", path: "/offer", group: "Collectors", drills: [] },
  {
    label: "Clubs and teams",
    path: "/clubs",
    group: "Catalog",
    drills: [
      "/stamdata/clubs/",
      "/stamdata/club-seasons/",
      "/stamdata/kits/",
      "/stamdata/seasons/",
    ],
  },
  {
    label: "Competitions",
    path: "/competitions",
    group: "Catalog",
    drills: ["/stamdata/leagues/"],
  },
  { label: "Players", path: "/players", group: "Catalog", drills: ["/stamdata/players/"] },
  { label: "Vision Matcher", path: "/vision", group: "Catalog", drills: [] },
  { label: "Ingest", path: "/ingest", group: "Catalog", drills: ["/ingest/"] },
  { label: "Security", path: "/security", group: "System", drills: [] },
  { label: "Audit log", path: "/audit", group: "System", drills: [] },
];

/** The place a page belongs to; the more specific drill wins (a report is not a Collector). */
export function placeFor(pathname: string): Place | undefined {
  const own = PLACES.find((place) => place.path === pathname);
  if (own) {
    return own;
  }
  let best: { place: Place; length: number } | undefined;
  for (const place of PLACES) {
    for (const prefix of place.drills) {
      if (pathname.startsWith(prefix) && prefix.length > (best?.length ?? 0)) {
        best = { place, length: prefix.length };
      }
    }
  }
  return best?.place;
}

/**
 * Where a User Data table of the old shell now lives, and whether it is the place's first view. A
 * place whose views are named in its address (`view`) gets that name instead of the table.
 */
const COLLECTOR_TABLES: Record<string, { path: string; first: boolean; view?: string }> = {
  user: { path: "/collectors", first: true },
  jersey: { path: "/jerseys", first: true },
  reports: { path: "/reports", first: true },
  conversations: { path: "/conversations", first: true },
  audit: { path: "/audit", first: true },
  "vision-labels": { path: "/vision", first: true },
  "vision-improve": { path: "/vision", first: true, view: "proposals" },
  "auth-events": { path: "/security", first: true },
  "auth-security": { path: "/security", first: true, view: "detections" },
};

const MASTER_DATA_TABLES: Record<string, string> = {
  club: "/clubs",
  league: "/competitions",
  player: "/players",
};

function withSearch(path: string, params: URLSearchParams): string {
  const rest = params.toString();
  return rest ? `${path}?${rest}` : path;
}

/**
 * Where an address of the old shell now lives, keeping its page, search and filters; null when the
 * address is already a place's own or a drill that did not move.
 */
export function legacyAddress(pathname: string, search: string): string | null {
  const params = new URLSearchParams(search);
  const table = params.get("table");
  if (pathname === "/collectors/offers") {
    return "/offer";
  }
  if (pathname === "/stamdata") {
    params.delete("table");
    // The shared table names its filters country and league (ticket 47).
    for (const [old, name] of [
      ["countryIds", "country"],
      ["leagueIds", "league"],
    ] as const) {
      const value = params.get(old);
      params.delete(old);
      if (value) {
        params.set(name, value);
      }
    }
    return withSearch(MASTER_DATA_TABLES[table ?? "club"] ?? "/clubs", params);
  }
  if (pathname === "/collectors" && table !== null) {
    const target = Object.entries(COLLECTOR_TABLES).find(([name]) => name === table)?.[1];
    if (!target) {
      return null;
    }
    // A place with one view needs no table in its address; a later view of the place keeps it.
    if (target.first) {
      params.delete("table");
    }
    if (target.view) {
      params.set("view", target.view);
    }
    return withSearch(target.path, params);
  }
  return null;
}
