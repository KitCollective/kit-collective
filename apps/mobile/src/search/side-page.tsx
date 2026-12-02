import type { CollectionDiscoverCatalogDrill } from "@kit/api-contract";
import { useState } from "react";
import { View } from "react-native";
import { resolvePhotoUrl } from "@/api/collection";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Crest, JerseyOfferTile, SeasonTabs, WishTile } from "@/ui";
import { gridColumns, inRows } from "@/ui/large-text";
import { useLargeText } from "@/ui/use-large-text";
import { jerseyGridStyle } from "./jersey-grid-style";
import { PageIdentity } from "./page-identity";
import { searchTilePhotoSource } from "./search-tile-photo";
import { sideMarkPath } from "./search-view-model";
import {
  ALL_SEASONS,
  buildSidePage,
  cardsForSeason,
  type SideCard,
  sideWishHref,
} from "./side-page-view-model";

/**
 * The page of a club or national team: what it is, its seasons, one card per jersey and, last,
 * the wish tile (docs/design-system.md → Søg: Club page).
 */
export function SidePageBody({
  drill,
  accessToken,
  onOpen,
  onWish,
}: {
  drill: CollectionDiscoverCatalogDrill;
  accessToken: string | null | undefined;
  onOpen: (href: string) => void;
  onWish: (href: ReturnType<typeof sideWishHref>) => void;
}) {
  const grid = jerseyGridStyle(useKitTheme());
  const columns = gridColumns(useLargeText().fontScale);
  const [chosen, setChosen] = useState(ALL_SEASONS);
  const page = buildSidePage(drill);
  // A reload can take the chosen season's last jersey away.
  const season = page.seasons.some((candidate) => candidate.value === chosen)
    ? chosen
    : ALL_SEASONS;
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  const cells: (SideCard | "wish")[] = [...cardsForSeason(page, season), "wish"];

  return (
    <>
      <PageIdentity
        testID="catalog-drill-identity"
        captionTestID="side-page-count"
        leading={
          <Crest
            uri={resolvePhotoUrl(sideMarkPath(page.side))}
            headers={headers}
            name={page.title}
            size="xl"
            plate
          />
        }
        title={page.title}
        caption={page.countLine}
      />
      <SeasonTabs
        testID="season-tabs"
        tabs={page.seasons.map(({ value, label }) => ({
          value,
          label,
          testID: `season-tab-${value}`,
        }))}
        value={season}
        onChange={setChosen}
      />
      <View testID="side-page-grid" style={grid.grid}>
        {inRows(cells, columns).map((pair) => (
          <View key={pair[0] === "wish" ? "wish" : pair[0]?.id} style={grid.row}>
            {pair.map((card) =>
              card === "wish" ? (
                <WishTile
                  key="wish"
                  testID="side-page-wish"
                  title={copy.search.side.wishTitle}
                  caption={copy.search.side.wishCaption}
                  onPress={() => onWish(sideWishHref(page, season))}
                />
              ) : (
                <JerseyOfferTile
                  key={card.id}
                  testID={`jersey-tile-${card.id}`}
                  photo={searchTilePhotoSource(card.photo, accessToken)}
                  season={card.season}
                  size={card.size}
                  detail={card.detail}
                  owner={card.owner}
                  mark={card.openForBid ? copy.search.side.openForBid : undefined}
                  onPress={() => onOpen(card.href)}
                />
              ),
            )}
            {columns === 2 && pair.length === 1 ? <View style={grid.cell} /> : null}
          </View>
        ))}
      </View>
    </>
  );
}
