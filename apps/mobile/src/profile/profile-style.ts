import type { Theme } from "@/kit-theme/theme";

/** Layout of the Profil's own pieces. Colours and text come from the shared components. */
export function profileStyle(theme: Theme) {
  return {
    scroll: { paddingBottom: theme.space.xxl },
    identity: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.lg,
      paddingHorizontal: theme.space.lg,
    },
    identityText: { flex: 1, gap: theme.space.xxs },
    /** With an action beside it: the action moves under when large text leaves no room. */
    identityWraps: { flexWrap: "wrap" as const },
    identityTextBesideAction: { flexGrow: 1, flexBasis: theme.space.xxxl * 3 },
    /** The count under the rail, with Se som andre trailing. It wraps with large text. */
    railCount: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      columnGap: theme.space.md,
      paddingHorizontal: theme.space.lg,
    },
    railCountText: {
      flexDirection: "row" as const,
      flexWrap: "wrap" as const,
      alignItems: "baseline" as const,
      columnGap: theme.space.sm,
    },
    /** Keeps the action and its label inside the screen with large text. */
    shrinks: { flexShrink: 1, maxWidth: "100%" as const },
    textAction: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.xxs,
      minHeight: theme.size.hitTarget,
    },
    /** The hairline above the first row; each row draws its own below. */
    rows: {
      marginHorizontal: theme.space.lg,
      borderTopWidth: 1,
      borderTopColor: theme.color.borderSubtle,
    },
    half: { flex: 1 },
    /** Two buttons of equal width inside a container that has its own side padding. */
    pair: { flexDirection: "row" as const, gap: theme.space.sm },
    stripPhoto: { flex: 1 },
    avatarBlock: {
      alignItems: "center" as const,
      gap: theme.space.xs,
      paddingVertical: theme.space.sm,
    },
    grid: { paddingHorizontal: theme.space.lg, gap: theme.space.lg },
    gridRow: { gap: theme.space.md },
    gridCell: { flex: 1 / 2 },
    gridCellFull: { paddingHorizontal: theme.space.lg },
    loadingRow: {
      flexDirection: "row" as const,
      paddingHorizontal: theme.space.lg,
      gap: theme.space.md,
    },
    choice: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.md,
      minHeight: theme.size.row,
      marginHorizontal: theme.space.lg,
      paddingVertical: theme.space.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    flush: { marginHorizontal: 0 },
    choiceLabel: { flexShrink: 1 },
    section: {
      paddingHorizontal: theme.space.lg,
      paddingTop: theme.space.xl,
      paddingBottom: theme.space.xs,
    },
    footnote: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.sm },
    endGroup: { paddingTop: theme.space.xl, gap: theme.space.sm },
    personRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.rowTall,
      marginHorizontal: theme.space.lg,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    personName: { flex: 1 },
    dockedScreen: { flex: 1 },
    dock: { paddingHorizontal: theme.space.lg, paddingTop: theme.space.md, gap: theme.space.sm },
    sheetActions: { gap: theme.space.sm },
    fieldFooter: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
    },
  };
}

/** The date wheel: five rows high, the chosen one in the middle band. */
export function wheelStyle(theme: Theme) {
  const row = theme.size.hitTarget;
  const visibleRows = 5;
  return {
    rowHeight: row,
    frame: { flexDirection: "row" as const, height: row * visibleRows },
    band: {
      position: "absolute" as const,
      left: 0,
      right: 0,
      top: row * ((visibleRows - 1) / 2),
      height: row,
      borderRadius: theme.radius.md,
      backgroundColor: theme.color.fillSecondary,
    },
    column: { flex: 1 },
    columnContent: { paddingVertical: row * ((visibleRows - 1) / 2) },
    item: { height: row, alignItems: "center" as const, justifyContent: "center" as const },
  };
}

/** Hent din samling: the preview of the list. */
export function exportPaperStyle(theme: Theme) {
  return {
    table: { backgroundColor: theme.color.fillSecondary, padding: theme.space.lg },
    paper: {
      backgroundColor: theme.color.surface,
      borderRadius: theme.radius.sm,
      padding: theme.space.lg,
      gap: theme.space.sm,
    },
    head: {
      flexDirection: "row" as const,
      alignItems: "flex-end" as const,
      justifyContent: "space-between" as const,
      gap: theme.space.sm,
      paddingBottom: theme.space.sm,
      borderBottomWidth: 2,
      borderBottomColor: theme.color.contentPrimary,
    },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      paddingBottom: theme.space.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    photo: { width: theme.size.avatar.md },
    main: { flex: 1 },
    facts: { alignItems: "flex-end" as const },
  };
}

/** Hjælp og kontakt: questions that unfold. */
export function helpStyle(theme: Theme) {
  return {
    item: {
      marginHorizontal: theme.space.lg,
      borderBottomWidth: 1,
      borderBottomColor: theme.color.borderSubtle,
    },
    question: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      gap: theme.space.md,
      minHeight: theme.size.row,
      paddingVertical: theme.space.sm,
    },
    questionText: { flex: 1 },
    answer: { paddingBottom: theme.space.lg },
  };
}
