import type { Theme } from "@/kit-theme/theme";

export function searchFieldStyle(theme: Theme) {
  const body = theme.type.body;

  return {
    box: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.hitTarget + theme.space.xs,
      paddingLeft: theme.space.lg,
      marginHorizontal: theme.space.lg,
      borderRadius: theme.radius.lg,
      backgroundColor: theme.color.fillSecondary,
    },
    input: {
      flex: 1,
      minHeight: theme.size.hitTarget,
      paddingRight: theme.space.lg,
      fontFamily: body.fontFamily,
      fontSize: body.fontSize,
      color: theme.color.contentPrimary,
    },
    placeholderColor: theme.color.contentSecondary,
  };
}
