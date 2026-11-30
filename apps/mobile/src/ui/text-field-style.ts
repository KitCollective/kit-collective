import type { Theme } from "@/kit-theme/theme";

export function textFieldStyle(
  theme: Theme,
  { focused, error, multiline }: { focused: boolean; error: boolean; multiline: boolean },
) {
  const border = error ? theme.color.danger : focused ? theme.color.contentPrimary : "transparent";
  const body = theme.type.body;

  return {
    container: { alignSelf: "stretch" as const, gap: theme.space.sm },
    box: {
      minHeight: multiline ? theme.size.button * 2 : theme.size.button,
      paddingHorizontal: theme.space.lg,
      paddingVertical: theme.space.md,
      borderRadius: theme.radius.lg,
      borderWidth: theme.space.xxs,
      borderColor: border,
      backgroundColor: theme.color.fillSecondary,
    },
    input: {
      fontFamily: body.fontFamily,
      fontSize: body.fontSize,
      color: theme.color.contentPrimary,
    },
    placeholderColor: theme.color.contentSecondary,
    status: { flexDirection: "row" as const, alignItems: "center" as const, gap: theme.space.xs },
  };
}
