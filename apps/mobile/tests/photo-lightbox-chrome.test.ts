import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../src/locales";

const lightboxPath = join(__dirname, "../src/components/photo-lightbox.tsx");
const confirmPath = join(__dirname, "../app/(capture)/confirm.tsx");
const confirmPhotosPath = join(__dirname, "../src/capture/use-confirm-photos.ts");
const photoSlotPath = join(__dirname, "../src/components/photo-slot.tsx");

describe("Photo lightbox chrome", () => {
  it("renders a 4:5 preview with top-left Luk and destructive Slet separate from Erstat", () => {
    const source = readFileSync(lightboxPath, "utf8");

    expect(source).toContain("previewHeight = (previewWidth * 5) / 4");
    expect(source).toContain("accessibilityLabel={copy.capture.common.close}");
    expect(copy.capture.common.close).toBe("Luk");
    expect(source).toContain('name="close"');
    expect(source).toContain("ButtonDock");
    expect(source).toContain("label={copy.capture.lightbox.replace}");
    expect(copy.capture.lightbox.replace).toBe("Erstat");
    expect(source).toContain('variant="secondary"');
    expect(source).toContain("label={copy.capture.lightbox.delete}");
    expect(copy.capture.lightbox.delete).toBe("Slet");
    expect(source).toContain('variant="destructive"');
    expect(source).toContain("copy.capture.lightbox.changeRole");
    expect(copy.capture.lightbox.changeRole).toBe("Skift rolle");
    expect(source).toContain("PHOTO_ROLES");
  });

  it("locks role chips to front, back, left, right, and other without Mærke", () => {
    const source = readFileSync(lightboxPath, "utf8");

    expect(source).toContain("copy.labels.photoRole");
    expect(source).toContain("copy.capture.lightbox.description");
    expect(copy.capture.lightbox.description).toBe("Beskrivelse");
    expect(source).toContain("copy.capture.lightbox.suggestions");
    expect(copy.capture.lightbox.suggestions).toContain("Vaskemærke");
    expect(source).not.toContain("Mærke");
    expect(JSON.stringify(copy.capture.lightbox)).not.toContain("Mærke");
  });
});

describe("Confirm photo slot behaviour", () => {
  it("opens the lightbox for a filled slot and the picker for an empty slot", () => {
    const source = readFileSync(confirmPath, "utf8");
    const photos = readFileSync(confirmPhotosPath, "utf8");

    expect(source).toContain("PhotoLightbox");
    expect(photos).toContain("setLightboxRole(role)");
    expect(photos).toContain("pickPhotoForRole(role)");
    expect(photos).toContain("bindUnboundPhotoToDraft");
    expect(photos).not.toContain("unbindPhoto(current, uri)");
    expect(photos).toContain("removeDraftPhoto");
    expect(photos).toContain("changeDraftPhotoRole");
    expect(photos).toContain("upsertDraftPhoto");
  });

  it("keeps Photo slot as the confirm-strip primitive with 4:5 tiles", () => {
    const source = readFileSync(photoSlotPath, "utf8");
    const viewer = readFileSync(
      join(__dirname, "../src/components/confirm-photo-viewer.tsx"),
      "utf8",
    );

    expect(source).toContain("confirm-strip");
    expect(source).toContain('"add"');
    expect(source).toContain("copy.capture.photoSlot.add");
    expect(copy.capture.photoSlot.add).toBe("Tilføj foto");
    expect(source).toContain("photoSlotHeight");
    expect(source).toContain("(width * 5) / 4");
    expect(viewer).toContain('labelPlacement="overlay"');
    expect(viewer).toContain("CONFIRM_VIEWER_WIDTH");
    expect(source).toContain("overlayBadge");
    expect(source).not.toContain("overlayBar");
    expect(source).toContain("theme.fillPrimary");
  });
});
