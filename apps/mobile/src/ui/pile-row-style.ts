import type { Theme } from "@/kit-theme/theme";

/** The Sorting moment: the photo travels into its pile, then the crest fades in. */
function pileMotion(theme: Theme) {
  const { reduced, duration, crestAfter } = theme.motion;
  const travel = reduced ? 0 : duration.base;
  return {
    photo: {
      from: reduced
        ? { opacity: 0 }
        : { opacity: 0, transform: [{ translateY: theme.size.rowTall }] },
      duration: duration.base,
    },
    crest: { from: { opacity: 0 }, delay: travel + crestAfter, duration: duration.quick },
    /** A new pile's row rises in under its photo (2026-12-02). */
    row: reduced
      ? null
      : {
          from: { opacity: 0, transform: [{ translateY: theme.space.md }] },
          duration: duration.quick,
        },
    /** The side or season lands on a row already there (2026-12-02): it fades in. */
    land: reduced ? null : { from: { opacity: 0 }, duration: theme.motion.land },
  };
}

export function pileRowStyle(theme: Theme) {
  const photo = {
    position: "absolute" as const,
    top: 0,
    width: theme.size.avatar.md,
    aspectRatio: theme.size.tileAspect,
    borderRadius: theme.radius.sm,
    borderWidth: theme.space.xxs,
    borderColor: theme.color.surface,
    backgroundColor: theme.color.fillSecondary,
    ...theme.elevation.selected,
  };

  return {
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.lg,
      paddingVertical: theme.space.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    /** Room for two photos, the back one peeking out to the right. */
    stack: {
      width: theme.size.avatar.md + theme.space.xl,
      height: theme.size.avatar.md / theme.size.tileAspect + theme.space.sm,
    },
    front: { ...photo, left: 0, transform: [{ rotate: "-4deg" }] },
    back: { ...photo, left: theme.space.lg, top: theme.space.sm, transform: [{ rotate: "6deg" }] },
    /** The next photo, not placed yet. */
    waiting: { ...photo, left: 0, opacity: 0.5 },
    image: { width: "100%" as const, height: "100%" as const, borderRadius: theme.radius.xs },
    crest: { width: theme.size.crest.md },
    /** Where the crest will be while Vision reads the jersey. */
    crestSlot: {
      width: theme.size.crest.md,
      aspectRatio: 1,
      borderRadius: theme.radius.pill,
      borderWidth: 1.5,
      borderStyle: "dashed" as const,
      borderColor: theme.color.contentDisabled,
    },
    text: { flex: 1, gap: theme.space.xxs },
    waitingText: { flex: 1, gap: theme.space.sm },
    motion: pileMotion(theme),
  };
}
