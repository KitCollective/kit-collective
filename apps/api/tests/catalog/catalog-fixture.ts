import { catalogLabel, club, country, type Db, kit, manufacturer, season } from "@kit/db";
import type { KitType } from "@kit/domain";
import { eq } from "drizzle-orm";

type Label = { locale: "da" | "en" | "mul"; kind: "label" | "alias"; text: string };

type FixtureKit = {
  key: string;
  club: string;
  season: string;
  type: KitType;
  manufacturer: string;
};

/** Clubs with the names and aliases a Collector's shirt may be read as. */
const CLUBS: Record<string, Label[]> = {
  fck: [
    { locale: "da", kind: "label", text: "F.C. København" },
    { locale: "en", kind: "label", text: "F.C. Copenhagen" },
    { locale: "da", kind: "alias", text: "FCK" },
  ],
  brondby: [
    { locale: "da", kind: "label", text: "Brøndby IF" },
    { locale: "da", kind: "alias", text: "BIF" },
  ],
  agf: [
    { locale: "da", kind: "label", text: "Aarhus GF" },
    { locale: "da", kind: "alias", text: "AGF" },
  ],
  arsenal: [
    { locale: "en", kind: "label", text: "Arsenal FC" },
    { locale: "en", kind: "alias", text: "Woolwich Arsenal" },
  ],
  bayern: [
    { locale: "da", kind: "label", text: "FC Bayern München" },
    { locale: "en", kind: "label", text: "FC Bayern Munich" },
  ],
  real: [{ locale: "mul", kind: "label", text: "Real Madrid" }],
};

const MANUFACTURERS = ["Hummel", "Adidas", "Nike"] as const;

export const FIXTURE_KITS: readonly FixtureKit[] = [
  { key: "fck-home-24", club: "fck", season: "2024/25", type: "home", manufacturer: "Adidas" },
  { key: "fck-away-24", club: "fck", season: "2024/25", type: "away", manufacturer: "Adidas" },
  { key: "bif-home-24", club: "brondby", season: "2024/25", type: "home", manufacturer: "Hummel" },
  { key: "bif-away-23", club: "brondby", season: "2023/24", type: "away", manufacturer: "Hummel" },
  { key: "agf-home-24", club: "agf", season: "2024/25", type: "home", manufacturer: "Hummel" },
  { key: "ars-home-23", club: "arsenal", season: "2023/24", type: "home", manufacturer: "Adidas" },
  { key: "fcb-home-23", club: "bayern", season: "2023/24", type: "home", manufacturer: "Adidas" },
  { key: "rma-home-23", club: "real", season: "2023/24", type: "home", manufacturer: "Adidas" },
];

export type SeededCatalog = { kitIds: Record<string, string>; clubIds: Record<string, string> };

/** Writes the fixture catalog: Club, CatalogLabel, Season, manufacturer and Kit rows. */
export async function seedMatchingCatalog(db: Db): Promise<SeededCatalog> {
  const [dk] = await db.select({ id: country.id }).from(country).where(eq(country.iso3166, "DK"));
  const clubIds: Record<string, string> = {};
  for (const [key, labels] of Object.entries(CLUBS)) {
    const [row] = await db.insert(club).values({ countryId: dk!.id }).returning();
    clubIds[key] = row!.id;
    await db
      .insert(catalogLabel)
      .values(
        labels.map((label) => ({ ...label, entityType: "club" as const, entityId: row!.id })),
      );
  }
  const manufacturerIds: Record<string, string> = {};
  for (const name of MANUFACTURERS) {
    const [row] = await db.insert(manufacturer).values({}).returning();
    manufacturerIds[name] = row!.id;
    await db.insert(catalogLabel).values({
      entityType: "manufacturer",
      entityId: row!.id,
      locale: "mul",
      kind: "label",
      text: name,
    });
  }
  const seasonIds: Record<string, string> = {};
  for (const label of ["2023/24", "2024/25"]) {
    const startYear = Number(label.slice(0, 4));
    const [row] = await db
      .insert(season)
      .values({
        label,
        startsOn: `${startYear}-07-01`,
        endsOn: `${startYear + 1}-06-30`,
        calendarKind: "split_year",
      })
      .returning();
    seasonIds[label] = row!.id;
  }
  const kitIds: Record<string, string> = {};
  for (const fixture of FIXTURE_KITS) {
    const [row] = await db
      .insert(kit)
      .values({
        clubId: clubIds[fixture.club]!,
        seasonId: seasonIds[fixture.season]!,
        type: fixture.type,
        manufacturerId: manufacturerIds[fixture.manufacturer]!,
      })
      .returning();
    kitIds[fixture.key] = row!.id;
  }
  return { kitIds, clubIds };
}
