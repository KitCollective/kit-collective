import type { Theme } from "@/kit-theme/theme";

export function pressStyle(theme: Theme, { pressed }: { pressed: boolean }) {
  return { transform: [{ scale: pressed ? theme.motion.pressScale : 1 }] };
}
