/**
 * The camera is dark in both modes, so its recipe takes the dark theme whatever the phone
 * shows (board Tilføj · Kamera · fotovejledning). Pure: `(theme) -> style`.
 */
import type { Theme } from "@/kit-theme/theme";

export function cameraStyle(theme: Theme) {
  const shutter = theme.size.row + theme.space.xl;

  return {
    root: { flex: 1, backgroundColor: theme.color.surface },
    header: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      paddingHorizontal: theme.space.xs,
      paddingBottom: theme.space.sm,
    },
    headerSide: {
      width: theme.size.hitTarget,
      height: theme.size.hitTarget,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    headerCount: { flex: 1 },
    viewfinder: { flex: 1, backgroundColor: theme.color.canvas },
    camera: { flex: 1 },
    controls: { alignItems: "center" as const, gap: theme.space.md, paddingTop: theme.space.lg },
    shutterRow: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      alignSelf: "stretch" as const,
      paddingHorizontal: theme.space.xl,
    },
    side: { flex: 1, alignItems: "flex-start" as const },
    sideEnd: { flex: 1, alignItems: "flex-end" as const },
    filmstrip: {
      width: theme.size.avatar.md,
      height: theme.size.row + theme.space.xs,
      borderRadius: theme.radius.sm,
      borderWidth: 1,
      borderColor: theme.color.contentSecondary,
      backgroundColor: theme.color.fillSecondary,
    },
    shutterRing: {
      width: shutter,
      height: shutter,
      borderRadius: theme.radius.pill,
      borderWidth: theme.space.xs,
      borderColor: theme.color.fillPrimary,
      padding: theme.space.xs,
    },
    shutterCore: {
      flex: 1,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.color.fillPrimary,
    },
    shutterDisabled: { opacity: 0.4 },
    proceed: {
      minHeight: theme.size.button,
      paddingHorizontal: theme.space.lg,
      borderRadius: theme.radius.lg,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: theme.color.fillPrimary,
    },
    proceedDisabled: { backgroundColor: theme.color.fillTertiary },
    gallery: {
      minHeight: theme.size.hitTarget,
      paddingHorizontal: theme.space.lg,
      justifyContent: "center" as const,
    },
  };
}
