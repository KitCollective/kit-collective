import { StyleSheet, Text, View } from "react-native";
import { collectionFactsNumeralStyle } from "@/collection/collection-facts-style";
import { NumberEmblem } from "@/components/number-emblem";
import type { FactRowView, PlayerRowView } from "@/jersey-detail/jersey-detail-view-model";
import { useTypography } from "@/theme/brand-fonts";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/use-theme";

const ROW_MIN_HEIGHT = 56;

/**
 * The foreign jersey's static title block, player row and fact rows. The own jersey page is built
 * from jersey-header.tsx and facts-row.tsx.
 *
 * Caption line, then the club in display 32 with the season in numeral 44 on the same baseline.
 * Nothing here can clip, whatever the Dynamic Type size: the line wraps, the club has no line
 * limit and the numeral keeps the taller line box `collectionFactsNumeralStyle` gives it.
 */
export function JerseyTitleBlock({
  caption,
  title,
  season,
}: {
  caption: string;
  title: string;
  season: string;
}) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View style={styles.titleBlock} testID="jersey-detail-title">
      <Text style={[typography.caption, { color: theme.contentSecondary }]}>{caption}</Text>
      <View
        style={styles.titleLine}
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${title}, ${season}`}
      >
        <Text style={[typography.displayLarge, styles.titleText, { color: theme.contentPrimary }]}>
          {title}
        </Text>
        <Text
          style={[
            collectionFactsNumeralStyle(typography.numeral44),
            styles.season,
            { color: theme.contentPrimary },
          ]}
        >
          {season}
        </Text>
      </View>
    </View>
  );
}

export function JerseyPlayerRow({ row }: { row: PlayerRowView }) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View
      accessible
      accessibilityLabel={row.accessibilityLabel}
      testID="jersey-detail-player-row"
      style={[styles.playerRow, { backgroundColor: theme.fillSecondary }]}
    >
      {row.kind === "player" ? (
        // A player without a shirt number has no emblem in the lock: empty tile (design gap).
        <NumberEmblem size="lg" state="rest" number={row.number ?? undefined} />
      ) : (
        <NumberEmblem size="lg" state="add" />
      )}
      <View style={styles.rowBody}>
        {row.kind === "player" ? (
          <>
            <Text style={[typography.label, { color: theme.contentPrimary }]} numberOfLines={2}>
              {row.name}
            </Text>
            <Text style={[typography.caption, { color: theme.contentSecondary }]}>
              {row.caption}
            </Text>
          </>
        ) : (
          <Text style={[typography.label, { color: theme.contentPrimary }]}>{row.title}</Text>
        )}
      </View>
    </View>
  );
}

/** Label-left / value-right List row. */
export function JerseyFactRow({ row, hairline }: { row: FactRowView; hairline: boolean }) {
  const theme = useTheme();
  const typography = useTypography();

  return (
    <View
      accessible
      accessibilityLabel={row.accessibilityLabel}
      testID={`jersey-detail-fact-${row.key}`}
      style={[
        styles.factRow,
        hairline && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.borderSubtle,
        },
      ]}
    >
      <Text style={[typography.body, { color: theme.contentSecondary }]}>{row.label}</Text>
      <Text
        style={[
          typography.label,
          styles.factValue,
          { color: row.muted ? theme.contentMuted : theme.contentPrimary },
        ]}
      >
        {row.value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  titleBlock: {
    gap: space.gapSm,
  },
  titleLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: space.gapMd,
    rowGap: space.gapSm,
  },
  titleText: {
    flexShrink: 1,
  },
  season: {
    flexShrink: 1,
  },
  playerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.gapMd,
    borderRadius: radius.md,
    padding: space.insetMd,
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  factRow: {
    minHeight: ROW_MIN_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.gapMd,
    paddingVertical: space.insetSm,
  },
  factValue: {
    flexShrink: 1,
    textAlign: "right",
  },
});
