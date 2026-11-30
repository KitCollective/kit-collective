/** What the camera place shows for a permission answer (board Tilføj · Kamera · adgang slået fra). */
import { copy } from "@/locales";

export type CameraAccessAction = "open-settings" | "gallery";

export type CameraAccess =
  | { kind: "camera" }
  | {
      kind: "denied";
      /** One printed line per entry. */
      title: readonly string[];
      body: string;
      primary: { label: string; action: CameraAccessAction };
      secondary: { label: string; action: CameraAccessAction };
    };

export function resolveCameraAccess(
  permission: { granted: boolean; status: string } | null | undefined,
): CameraAccess {
  // Unknown and not yet asked both show the camera; the shutter asks.
  if (!permission || permission.granted || permission.status !== "denied") {
    return { kind: "camera" };
  }
  return {
    kind: "denied",
    title: copy.capture.cameraDenied.title,
    body: copy.capture.cameraDenied.body,
    primary: { label: copy.capture.cameraDenied.openSettings, action: "open-settings" },
    secondary: { label: copy.capture.cameraDenied.gallery, action: "gallery" },
  };
}
