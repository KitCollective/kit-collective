import type { Theme } from "@/kit-theme/theme";

const COLUMNS = 3;

export function failedPhotosStyle(theme: Theme, { windowWidth }: { windowWidth: number }) {
  const gap = theme.space.xxs;
  // Rounded down, so three never wrap to two on a fraction of a point.
  const cell = Math.floor((windowWidth - gap * (COLUMNS - 1)) / COLUMNS);

  return {
    // Edge to edge, as photos in a strip are.
    grid: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap },
    cell: {
      width: cell,
      aspectRatio: theme.size.tileAspect,
      backgroundColor: theme.color.fillSecondary,
    },
    // Faded: the photo is on the phone, not yet in the collection.
    photo: { flex: 1, opacity: 0.55 },
  };
}
