/**
 * The Tab bar belongs to the five root places only (docs/design-system.md, Tab bar,
 * revision 2026-11-29). Everything pushed on top of one hides it.
 */
export function tabBarHidden(
  segments: readonly string[],
  params: { shelf?: string | string[] } = {},
): boolean {
  if (segments[0] !== "(tabs)") {
    return false;
  }
  // Se alle on Søg is pushed on the root route itself, told apart only by its param.
  return segments.length > 2 || (segments[1] === "search" && Boolean(params.shelf));
}
