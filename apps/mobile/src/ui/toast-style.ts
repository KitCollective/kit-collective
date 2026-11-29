import type { Theme } from "@/kit-theme/theme";

export type ToastVariant = "neutral" | "error";

export function toastStyle(theme: Theme, { variant }: { variant: ToastVariant }) {
  return {
    pill: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.sm,
      minHeight: theme.size.hitTarget,
      maxWidth: "90%" as const,
      paddingHorizontal: theme.space.xl,
      paddingVertical: theme.space.md,
      borderRadius: theme.radius.md,
      backgroundColor: variant === "error" ? theme.color.danger : theme.color.fillPrimary,
      ...theme.elevation.float,
    },
    action: {
      minHeight: theme.size.hitTarget,
      minWidth: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    textColor: "contentInverse" as const,
  };
}
