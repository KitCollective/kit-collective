import type { Theme } from "@/kit-theme/theme";

/** The Søg field: a quiet block at rest, a pill at the top of the screen while searching. */
export function searchFieldStyle(theme: Theme, { active }: { active: boolean }) {
  return {
    field: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      // A minimum, never a fixed height: the text grows with Dynamic Type.
      minHeight: active ? theme.space.xxxl : theme.size.button,
      borderRadius: active ? theme.radius.pill : theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
      // Back and Clear carry their own inset.
      paddingHorizontal: active ? theme.space.xs : theme.space.lg,
    },
    input: {
      flex: 1,
      alignSelf: "stretch" as const,
      fontFamily: theme.type.body.fontFamily,
      fontSize: theme.type.body.fontSize,
      color: theme.color.contentPrimary,
    },
    placeholderColor: theme.color.contentSecondary,
  };
}
