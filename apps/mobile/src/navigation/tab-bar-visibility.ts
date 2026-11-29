/**
 * The Tab bar belongs to the five root places only (docs/design-system.md, Tab bar,
 * revision 2026-11-29). Everything pushed on top of one hides it.
 */
export function tabBarHidden(segments: readonly string[]): boolean {
  return segments[0] === "(tabs)" && segments.length > 2;
}
