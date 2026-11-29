import type { Theme } from "@/kit-theme/theme";

export function amountFieldStyle(theme: Theme) {
  const print = theme.type.numberXl;

  return {
    container: { alignItems: "center" as const, gap: theme.space.sm },
    line: {
      flexDirection: "row" as const,
      alignItems: "baseline" as const,
      justifyContent: "center" as const,
      gap: theme.space.sm,
      paddingHorizontal: theme.space.sm,
      borderBottomWidth: theme.size.rail,
      borderBottomColor: theme.color.contentPrimary,
    },
    input: {
      minWidth: theme.size.button * 2,
      textAlign: "center" as const,
      fontFamily: print.fontFamily,
      fontSize: print.fontSize,
      color: theme.color.contentPrimary,
    },
    placeholderColor: theme.color.contentDisabled,
  };
}

/** Whole numbers only, without leading zeros. */
export function sanitizeAmount(text: string): string {
  return text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
}

export function amountLabel(label: string, value: string, unit: string): string {
  return value ? `${label}, ${value} ${unit}` : label;
}
