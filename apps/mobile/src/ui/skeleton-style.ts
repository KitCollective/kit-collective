import type { Theme } from "@/kit-theme/theme";
import { stripSliceStyle } from "./jersey-rail-style";

export type SkeletonShape = "tile" | "line" | "crest" | "slice";

export function skeletonStyle(theme: Theme, { shape }: { shape: SkeletonShape }) {
  const boxes = {
    tile: {
      alignSelf: "stretch" as const,
      aspectRatio: theme.size.tileAspect,
      borderRadius: theme.radius.lg,
    },
    line: {
      alignSelf: "stretch" as const,
      height: theme.space.md,
      borderRadius: theme.radius.pill,
    },
    crest: {
      width: theme.size.crest.sm,
      height: theme.size.crest.sm,
      borderRadius: theme.radius.pill,
    },
    slice: { alignSelf: "stretch" as const, ...stripSliceStyle(theme) },
  };
  const box: {
    alignSelf?: "stretch";
    aspectRatio?: number;
    width?: number;
    height?: number;
    borderRadius?: number;
    borderBottomLeftRadius?: number;
    borderBottomRightRadius?: number;
  } = boxes[shape];

  return {
    box: { ...box, backgroundColor: theme.color.fillSecondary },
    pulseTo: theme.motion.pulse.opacity,
    pulseDuration: theme.motion.pulse.duration,
  };
}
