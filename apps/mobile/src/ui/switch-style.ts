import type { Theme } from "@/kit-theme/theme";

export function switchStyle(theme: Theme, { on, disabled }: { on: boolean; disabled: boolean }) {
  const { width, height, thumb } = theme.size.switch;
  const padding = (height - thumb) / 2;
  const offThumb = theme.scheme === "dark" ? theme.color.contentSecondary : theme.color.surface;

  return {
    hit: {
      minHeight: theme.size.hitTarget,
      justifyContent: "center" as const,
      alignItems: "flex-end" as const,
    },
    track: {
      width,
      height,
      padding,
      borderRadius: theme.radius.pill,
      backgroundColor: on ? theme.color.fillPrimary : theme.color.fillTertiary,
      opacity: disabled ? 0.4 : 1,
    },
    thumb: {
      width: thumb,
      height: thumb,
      borderRadius: theme.radius.pill,
      backgroundColor: on ? theme.color.contentInverse : offThumb,
      ...theme.elevation.selected,
    },
    thumbOffset: on ? width - thumb - padding * 2 : 0,
    duration: theme.motion.reduced ? 0 : theme.motion.duration.quick,
  };
}
