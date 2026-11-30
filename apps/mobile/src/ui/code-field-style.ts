import type { Theme } from "@/kit-theme/theme";

export function codeFieldStyle(theme: Theme, { error = false }: { error?: boolean } = {}) {
  const cell = {
    flex: 1,
    minHeight: theme.size.button + theme.space.sm,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderRadius: theme.radius.md,
    borderWidth: theme.space.xxs,
    borderColor: error ? theme.color.danger : "transparent",
    backgroundColor: theme.color.fillSecondary,
  };

  return {
    row: { flexDirection: "row" as const, gap: theme.space.sm },
    cell,
    activeCell: {
      ...cell,
      borderColor: error ? theme.color.danger : theme.color.contentPrimary,
      backgroundColor: theme.color.surface,
    },
    /** Covers the cells, invisible: it holds the keyboard, paste and one-time-code fill. */
    input: {
      position: "absolute" as const,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      opacity: 0.01,
      // Low opacity alone still lets the digits show through.
      color: "transparent",
    },
  };
}

export function sanitizeCode(text: string, length: number): string {
  return text.replace(/\D/g, "").slice(0, length);
}

export function codeCells(value: string, length: number, focused: boolean) {
  return Array.from({ length }, (_, index) => ({
    position: index + 1,
    digit: value[index] ?? "",
    active: focused && index === value.length,
  }));
}
