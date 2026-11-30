import type { Theme } from "@/kit-theme/theme";

export function photoThumbStyle(theme: Theme, { selected }: { selected: boolean }) {
  return {
    frame: {
      width: theme.size.avatar.lg,
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.sm,
      overflow: "hidden" as const,
      backgroundColor: theme.color.fillSecondary,
      borderWidth: theme.space.xxs,
      borderColor: selected ? theme.color.contentPrimary : "transparent",
    },
    /** A chosen photo is lifted and tilted, so it reads as picked up without a drag. */
    lift: selected
      ? {
          transform: [{ rotate: `-${theme.motion.distance.swingDegrees}deg` }],
          borderRadius: theme.radius.sm,
          ...theme.elevation.float,
        }
      : {},
  };
}
