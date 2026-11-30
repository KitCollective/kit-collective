/** What the camera place shows for a permission answer (board Tilføj · Kamera · adgang slået fra). */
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
    title: ["Kameraet", "er slået fra"],
    body: "Slå kameraet til i Indstillinger, eller vælg billeder, du allerede har.",
    primary: { label: "Åbn Indstillinger", action: "open-settings" },
    secondary: { label: "Vælg fra galleri", action: "gallery" },
  };
}
