/** Recipes for the add-a-jersey places. Pure: `(theme) -> style`. */
import type { Theme } from "@/kit-theme/theme";
import { segmentedControlStyle } from "@/ui/segmented-control-style";

export function captureScrollStyle(theme: Theme) {
  return {
    fill: { flex: 1 },
    content: { flexGrow: 1, paddingBottom: theme.space.lg, gap: theme.space.lg },
  };
}

export function sourceSheetStyle(theme: Theme, { pressed = false }: { pressed?: boolean } = {}) {
  return {
    tile: {
      minHeight: theme.size.row * 2 + theme.space.xl,
      padding: theme.space.lg,
      gap: theme.space.lg,
      justifyContent: "space-between" as const,
      borderRadius: theme.radius.lg,
      backgroundColor: pressed ? theme.color.fillTertiary : theme.color.fillSecondary,
    },
    tileSlot: { flex: 1 },
    grow: { flex: 1 },
  };
}

export function savedSheetStyle(theme: Theme) {
  return {
    thumb: { width: theme.size.row * 2 },
    text: { flex: 1 },
  };
}

export function cameraDeniedStyle(theme: Theme) {
  return {
    body: { flex: 1, justifyContent: "center" as const, paddingBottom: theme.space.xxxl },
  };
}

/** The photos kept while offline: edge to edge, three across. */
export function offlineGridStyle(theme: Theme) {
  return {
    grid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: theme.space.xxs },
    cell: { width: "33%" as const, aspectRatio: theme.size.tileAspect },
    photo: { flex: 1, backgroundColor: theme.color.fillSecondary },
  };
}

export function identityBlockStyle(theme: Theme) {
  return {
    block: { minHeight: theme.size.hitTarget },
    side: { flex: 1 },
    name: { flexShrink: 1 },
    sideBone: { width: "55%" as const },
    seasonBone: { width: "28%" as const },
    detailBone: { width: "40%" as const },
    /** The season slot beside the name, when it holds the Vælg sæson pill. */
    headlineRow: (stacked: boolean) => ({
      flexDirection: stacked ? ("column" as const) : ("row" as const),
      alignItems: stacked ? ("flex-start" as const) : ("flex-end" as const),
      gap: theme.space.md,
    }),
    headlineBlock: (stacked: boolean) =>
      stacked ? { alignSelf: "stretch" as const } : { flex: 1 },
    /** Ret: lower than a hit target to the eye, a whole one to the thumb. */
    smallPillTarget: { minHeight: theme.size.hitTarget, justifyContent: "center" as const },
    smallPill: {
      minHeight: theme.space.xxl + theme.space.xs,
      paddingHorizontal: theme.space.lg,
      borderRadius: theme.radius.pill,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: theme.color.fillSecondary,
    },
    pill: (tone: "primary" | "secondary") => ({
      container: {
        minHeight: theme.size.hitTarget,
        paddingHorizontal: theme.space.lg,
        borderRadius: theme.radius.pill,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        backgroundColor: tone === "primary" ? theme.color.fillPrimary : theme.color.fillSecondary,
      },
      labelColor: tone === "primary" ? ("contentInverse" as const) : ("contentPrimary" as const),
    }),
  };
}

/** The season suggestions: the size row's track and cells, wrapping when they stop fitting. */
export function seasonStripStyle(theme: Theme) {
  const segmented = segmentedControlStyle(theme, { kind: "number" });
  const cell = { ...segmented.cell, paddingHorizontal: theme.space.sm };

  return {
    track: { ...segmented.track, flexWrap: "wrap" as const },
    item: { flexGrow: 1 },
    otherItem: { flexGrow: 0 },
    cell,
  };
}

export function photoStripStyle(theme: Theme) {
  return {
    strip: {
      flexDirection: "row" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
    },
    addTile: {
      width: theme.size.avatar.md,
      alignSelf: "stretch" as const,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      gap: theme.space.xs,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.fillSecondary,
    },
  };
}

export function loadingStyle(theme: Theme) {
  return {
    screen: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      gap: theme.space.md,
      padding: theme.space.xl,
      backgroundColor: theme.color.canvas,
    },
  };
}

export function detailsSummaryStyle(theme: Theme) {
  return {
    thumb: { width: theme.size.row },
    text: { flex: 1 },
  };
}

/** The picker's photos: edge to edge, four across. */
export function pickGridStyle(theme: Theme) {
  return {
    row: { gap: theme.space.xxs },
    content: { gap: theme.space.xxs, paddingBottom: theme.space.lg },
  };
}
