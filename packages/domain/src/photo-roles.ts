/** The roles capture offers: the four sides and any other photo. */
export const PHOTO_ROLES = ["front", "back", "left", "right", "other"] as const;
export type PhotoRole = (typeof PHOTO_ROLES)[number];

/** Close-ups added on the jersey page. A jersey may hold several of each. */
export const DETAIL_PHOTO_ROLES = ["signature", "neck_label", "badge"] as const;
export type DetailPhotoRole = (typeof DETAIL_PHOTO_ROLES)[number];

/** Closed set for UserJerseyPhoto.role — stored value, not free text. */
export const USER_JERSEY_PHOTO_ROLES = [...PHOTO_ROLES, ...DETAIL_PHOTO_ROLES] as const;
export type UserJerseyPhotoRole = (typeof USER_JERSEY_PHOTO_ROLES)[number];

/** The longest story a Collector can write on a UserJersey. */
export const MAX_USER_JERSEY_NOTES_LENGTH = 1000;

/** Universal roles — at most one of each per UserJersey. */
export const UNIVERSAL_PHOTO_ROLES = ["front", "back", "left", "right"] as const;
export type UniversalPhotoRole = (typeof UNIVERSAL_PHOTO_ROLES)[number];

export const MAX_USER_JERSEY_PHOTOS = 10;

/** Danish labels for photo role slots (UI only). */
export const PHOTO_ROLE_LABELS_DA: Record<UserJerseyPhotoRole, string> = {
  front: "Forside",
  back: "Bagside",
  left: "Venstre",
  right: "Højre",
  other: "Andet",
  signature: "Signatur",
  neck_label: "Nakkemærke",
  badge: "Badge",
};

export function isUniversalPhotoRole(role: UserJerseyPhotoRole): role is UniversalPhotoRole {
  return UNIVERSAL_PHOTO_ROLES.some((universal) => universal === role);
}

export type JerseyPhotoInput = {
  role: UserJerseyPhotoRole;
  label?: string | null | undefined;
};

export type JerseyPhotoValidationError =
  | "too_few_photos"
  | "too_many_photos"
  | "duplicate_universal_role"
  | "label_on_universal_role";

export function validateJerseyPhotos(
  photos: JerseyPhotoInput[],
): JerseyPhotoValidationError | null {
  if (photos.length < 1) {
    return "too_few_photos";
  }
  if (photos.length > MAX_USER_JERSEY_PHOTOS) {
    return "too_many_photos";
  }

  const universalSeen = new Set<UniversalPhotoRole>();
  for (const photo of photos) {
    const label = photo.label?.trim();
    if (label && photo.role !== "other") {
      return "label_on_universal_role";
    }
    if (isUniversalPhotoRole(photo.role)) {
      if (universalSeen.has(photo.role)) {
        return "duplicate_universal_role";
      }
      universalSeen.add(photo.role);
    }
  }

  return null;
}
