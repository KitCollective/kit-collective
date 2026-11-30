import type { ImageSourcePropType } from "react-native";
import type { DemoExampleId } from "@/first-session/session";

/**
 * The welcome and try-it jerseys. Bundled by a dated exception in
 * docs/design-system.md (2026-11-30): AI-generated, showing no real club. Every
 * other jersey photo comes from the API.
 */
const EXAMPLE_PHOTOS: Record<DemoExampleId, ImageSourcePropType> = {
  "example-1": require("../../assets/first-session/example-red.jpg"),
  "example-2": require("../../assets/first-session/example-white.jpg"),
  "example-3": require("../../assets/first-session/example-blue.jpg"),
  "example-4": require("../../assets/first-session/example-pink.jpg"),
  "example-5": require("../../assets/first-session/example-sky.jpg"),
};

export function examplePhoto(id: DemoExampleId): ImageSourcePropType {
  return EXAMPLE_PHOTOS[id];
}
