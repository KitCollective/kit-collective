import type { Theme } from "@/kit-theme/theme";

/** A first press brings a jersey forward; a press on the forward one opens it. */
export function forwardOrOpen(forward: string | null, pressed: string) {
  return { forward: pressed, open: forward === pressed ? pressed : null };
}

/**
 * Where the slices of one group hang. They are placed by `translateX`, so the neighbours can
 * give way with transform alone (docs/design-system.md, Revision 2026-11-28 → motion).
 */
export function railLayout(theme: Theme, count: number, forwardIndex: number | null) {
  const sliceWidth = theme.size.row;
  const forwardWidth = theme.size.row * 3;
  const step = sliceWidth + theme.space.xxs;
  const extra = forwardWidth - sliceWidth;
  const start = theme.space.lg;
  // The forward jersey is a whole 4:5 photo, and the row it hangs in grows to its height.
  const height =
    forwardIndex === null ? theme.space.xxxl * 3 : forwardWidth / theme.size.tileAspect;

  const slices = Array.from({ length: count }, (_, index) => {
    const isForward = index === forwardIndex;
    const pushed = forwardIndex !== null && index > forwardIndex;
    return {
      x: start + index * step + (pushed ? extra : 0),
      width: isForward ? forwardWidth : sliceWidth,
      height,
      isForward,
    };
  });

  const last = slices[count - 1];
  return {
    height,
    width: last ? last.x + last.width + start : 0,
    captionLeft: forwardIndex === null ? start : start + forwardIndex * step,
    slices,
  };
}

export function jerseyRailStyle(theme: Theme) {
  const reduced = theme.motion.reduced;

  return {
    content: { paddingTop: theme.space.md, gap: theme.space.xl },
    heading: { paddingHorizontal: theme.space.lg, paddingBottom: theme.space.sm },
    rail: { height: theme.size.rail, backgroundColor: theme.color.rail },
    place: { position: "absolute" as const, left: 0, top: 0 },
    slice: {
      overflow: "hidden" as const,
      borderBottomLeftRadius: theme.radius.sm,
      borderBottomRightRadius: theme.radius.sm,
      backgroundColor: theme.color.fillSecondary,
    },
    /** The shadow sits on an unclipped box; the photo is clipped inside it. */
    forward: {
      borderBottomLeftRadius: theme.radius.md,
      borderBottomRightRadius: theme.radius.md,
      backgroundColor: theme.color.fillSecondary,
      ...theme.elevation.float,
    },
    forwardClip: {
      flex: 1,
      overflow: "hidden" as const,
      borderBottomLeftRadius: theme.radius.md,
      borderBottomRightRadius: theme.radius.md,
    },
    photo: { width: "100%" as const, height: "100%" as const },
    caption: {
      flexDirection: "row" as const,
      alignItems: "baseline" as const,
      gap: theme.space.sm,
      paddingTop: theme.space.sm,
      paddingRight: theme.space.lg,
    },
    motion: {
      duration: theme.motion.duration.base,
      moves: reduced ? ("none" as const) : ["transform" as const],
      enterFrom: reduced
        ? { opacity: 0 }
        : { opacity: 0, transform: [{ scale: 1 / theme.motion.distance.grow }] },
    },
  };
}
