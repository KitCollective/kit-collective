import { ScrollView, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { resolvePhotoUrl } from "@/api/collection";
import type { SeasonCell, SeasonsBlock, SidePage } from "@/collection/side-page-model";
import { seasonColumns, sidePageStyle } from "@/collection/side-page-style";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { JerseyPhoto, JerseyTile, Pressable, ProgressBar, Text } from "@/ui";
import { inRows } from "@/ui/large-text";
import { useGridColumns } from "@/ui/use-large-text";

type Headers = Record<string, string> | undefined;

/** One hanger, drawn as on the empty Samling rail. */
const HANGER = "M28 30V18a9 9 0 1 1 9-9M28 30l-24 16h48z";

/**
 * Samling's side page under its DrillHeader (docs/design-system.md, Trøjerummet 5 → Revision
 * 2026-12-03 · Samling 2.1, C): the seasons block when the side's seasons are known, then the
 * Collector's own jerseys of that side.
 */
export function SidePageBody({
  page,
  accessToken,
  bottomInset,
  onOpen,
  onWish,
}: {
  page: SidePage;
  accessToken: string | null;
  bottomInset: number;
  onOpen: (jerseyId: string) => void;
  onWish: (seasonId: string) => void;
}) {
  const style = sidePageStyle(useKitTheme());
  const columns = useGridColumns();
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  return (
    <ScrollView
      testID="side-page"
      contentContainerStyle={[style.content, { paddingBottom: bottomInset }]}
    >
      {page.seasons ? (
        <Seasons block={page.seasons} headers={headers} onOpen={onOpen} onWish={onWish} />
      ) : null}
      <View style={style.tiles}>
        {page.seasons ? (
          <Text variant="heading" accessibilityRole="header">
            {copy.collection.sidePage.owned}
          </Text>
        ) : null}
        {inRows(page.tiles, columns).map((tiles) => (
          <View key={tiles[0]?.id} style={style.tileRow}>
            {tiles.map((tile) => {
              const photo = tile.jersey.photos[0];
              return (
                <JerseyTile
                  key={tile.id}
                  photo={
                    photo ? { uri: resolvePhotoUrl(photo.photoUrl, "grid"), headers } : undefined
                  }
                  club={tile.club}
                  crestUri={tile.markUrl ? resolvePhotoUrl(tile.markUrl) : undefined}
                  crestHeaders={headers}
                  season={tile.season}
                  detail={tile.detail}
                  pill={tile.pill}
                  isPrivate={tile.isPrivate}
                  onPress={() => onOpen(tile.id)}
                  testID={`jersey-tile-${tile.id}`}
                />
              );
            })}
            {tiles.length === 1 && columns === 2 ? <View style={style.cell} /> : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Seasons({
  block,
  headers,
  onOpen,
  onWish,
}: {
  block: SeasonsBlock;
  headers: Headers;
  onOpen: (jerseyId: string) => void;
  onWish: (seasonId: string) => void;
}) {
  const style = sidePageStyle(useKitTheme());
  const columns = seasonColumns(useWindowDimensions().fontScale);
  const rows = inRows(block.cells, columns);

  return (
    <View testID="side-page-seasons" style={style.block}>
      <View style={style.progress}>
        <View
          style={style.count}
          accessible
          accessibilityLabel={block.progressLabel}
          testID="side-page-count"
        >
          <Text variant="seasonMd">{block.owned}</Text>
          {/* Trøjerummet has no `content.muted` text colour; secondary is the nearest. */}
          <Text variant="seasonMd" color="contentSecondary">
            /{block.total}
          </Text>
        </View>
        {block.span ? (
          <Text variant="caption" color="contentSecondary" testID="side-page-span">
            {block.span}
          </Text>
        ) : null}
      </View>
      <ProgressBar done={block.owned} total={block.total} label={block.progressLabel} />
      <View style={style.grid}>
        {rows.map((cells) => (
          <View key={cells[0]?.seasonId} style={style.row}>
            {cells.map((cell) => (
              <SeasonTile
                key={cell.seasonId}
                cell={cell}
                headers={headers}
                onOpen={onOpen}
                onWish={onWish}
              />
            ))}
            {/* A short last row keeps its tiles the width of a full row's. */}
            {cells.length < columns ? (
              <View style={[style.cell, { flex: columns - cells.length }]} />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function SeasonTile({
  cell,
  headers,
  onOpen,
  onWish,
}: {
  cell: SeasonCell;
  headers: Headers;
  onOpen: (jerseyId: string) => void;
  onWish: (seasonId: string) => void;
}) {
  const style = sidePageStyle(useKitTheme());

  if (cell.kind === "owned") {
    const photo = cell.jersey.photos[0];
    return (
      <Pressable
        grow
        testID={`side-season-${cell.seasonId}`}
        accessibilityLabel={cell.label}
        onPress={() => onOpen(cell.jersey.id)}
      >
        <View style={style.cell}>
          <JerseyPhoto
            source={photo ? { uri: resolvePhotoUrl(photo.photoUrl, "grid"), headers } : undefined}
          />
          <Text variant="seasonSm">{cell.season}</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      grow
      haptic="commit"
      disabled={cell.wished}
      testID={`side-season-${cell.seasonId}`}
      accessibilityLabel={cell.label}
      accessibilityState={{ disabled: cell.wished }}
      onPress={() => onWish(cell.seasonId)}
    >
      <View style={style.cell}>
        <View style={style.missing}>
          <Svg width="56" height="48" viewBox="0 0 56 48">
            <Path
              d={HANGER}
              fill="none"
              stroke={style.hangerColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <Text variant="seasonSm" color="contentSecondary">
          {cell.season}
        </Text>
        <Text variant="label" color={cell.wished ? "contentSecondary" : "contentPrimary"}>
          {cell.wished
            ? copy.collection.sidePage.seasons.wished
            : copy.collection.sidePage.seasons.wish}
        </Text>
      </View>
    </Pressable>
  );
}
