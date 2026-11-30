import type { Theme } from "@/kit-theme/theme";

export function photoStageStyle(theme: Theme, { failed }: { failed: boolean }) {
  return {
    // Takes the room the facts and actions leave, so a small phone never pushes them off.
    frame: {
      flex: 1,
      alignSelf: "stretch" as const,
      borderRadius: theme.radius.lg,
      overflow: "hidden" as const,
      backgroundColor: theme.color.fillSecondary,
      borderWidth: failed ? theme.space.xxs : 0,
      borderColor: theme.color.danger,
    },
    scanLine: {
      position: "absolute" as const,
      left: 0,
      right: 0,
      top: 0,
      height: theme.space.xxs,
      backgroundColor: theme.color.surface,
    },
    scanDuration: 900,
  };
}
