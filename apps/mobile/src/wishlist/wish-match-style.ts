import type { Theme } from "@/kit-theme/theme";
import type { FoundMomentPhase } from "./found-moment";

/**
 * The found-wish moment. A grey layer in the `saturation` blend takes the colour out of the photo
 * below it and fades away, so only opacity and transform move. Reduced motion shows the end state.
 */
export function foundMomentStyle(theme: Theme, { phase }: { phase: FoundMomentPhase }) {
  const waiting = phase === "waiting" && !theme.motion.reduced;
  const duration = theme.motion.reduced ? 0 : theme.motion.duration.slow;
  return {
    duration,
    grey: {
      position: "absolute" as const,
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: theme.color.contentSecondary,
      mixBlendMode: "saturation" as const,
      opacity: waiting ? 1 : 0,
      pointerEvents: "none" as const,
    },
    underline: {
      height: theme.space.xxs,
      backgroundColor: theme.color.contentPrimary,
      transformOrigin: "left",
      transform: [{ scaleX: waiting ? 0 : 1 }],
    },
  };
}

/** A found wish: the photo edge to edge, then who has it and the one action. */
export function wishMatchStyle(theme: Theme) {
  return {
    container: { alignSelf: "stretch" as const, paddingBottom: theme.space.lg },
    // `isolate` keeps the grey layer's blend inside the photo.
    photo: { alignSelf: "stretch" as const, isolation: "isolate" as const },
    pill: { position: "absolute" as const, top: theme.space.sm, left: theme.space.sm },
    info: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.md,
    },
    text: { flex: 1, gap: theme.space.xxs },
    /** Hugs the title, so the moment's underline is as wide as the words. */
    title: { alignSelf: "flex-start" as const, gap: theme.space.xxs },
    loadProbe: {
      position: "absolute" as const,
      width: theme.space.xxs,
      height: theme.space.xxs,
      opacity: 0,
    },
    action: { paddingHorizontal: theme.space.lg },
    others: {
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.md,
    },
    other: { width: theme.size.avatar.lg + theme.space.xl, gap: theme.space.xs },
  };
}
