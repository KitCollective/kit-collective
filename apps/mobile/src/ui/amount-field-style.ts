import type { Theme } from "@/kit-theme/theme";

export function amountFieldStyle(theme: Theme) {
  const print = theme.type.numberXl;
  const digits = {
    fontFamily: print.fontFamily,
    fontSize: print.fontSize,
    textAlign: "center" as const,
  };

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
    box: { minWidth: theme.size.button },
    // The input cannot size itself to its value, so this invisible copy of the amount does.
    sizer: { ...digits, opacity: 0, paddingHorizontal: theme.space.md },
    input: {
      ...digits,
      position: "absolute" as const,
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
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
