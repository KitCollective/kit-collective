import { PHOTO_ROLES, type PhotoRole } from "@kit/domain";
import { copy } from "@/locales";

export type ConfirmPhotoStrip = {
  /** Filled roles only, in role order. No empty role slots, no Upload tile. */
  roles: PhotoRole[];
  showAddTile: boolean;
  capHelper: string | null;
};

export function confirmPhotoStrip(
  photoUris: Record<PhotoRole, string | undefined>,
  options: { photoCount: number },
): ConfirmPhotoStrip {
  const atCap = options.photoCount >= 10;
  return {
    roles: PHOTO_ROLES.filter((role) => Boolean(photoUris[role])),
    showAddTile: !atCap,
    capHelper: atCap ? copy.capture.photos.capHelper : null,
  };
}

/**
 * One jersey: the index (circle 1 + add) trails the header title. Two or more: it drops to
 * its own scrolling row under the header and keeps the per-jersey photo count.
 */
export function confirmJerseyIndexPlacement(jerseyCount: number): "header" | "row" {
  return jerseyCount >= 2 ? "row" : "header";
}
