import type { CollectionExportFormat } from "@kit/api-contract";
import { File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { getApiBaseUrl } from "@/api/config";

const TYPES: Record<CollectionExportFormat, { mimeType: string; UTI: string }> = {
  pdf: { mimeType: "application/pdf", UTI: "com.adobe.pdf" },
  csv: { mimeType: "text/csv", UTI: "public.comma-separated-values-text" },
};

/** Fetches the Collector's own list and hands the file to the system's share sheet. */
export async function shareCollectionExport(
  accessToken: string,
  format: CollectionExportFormat,
): Promise<void> {
  // Loaded on use: a binary built before the module was added still runs every other screen.
  const Sharing = await import("expo-sharing");
  const date = new Date().toISOString().slice(0, 10);
  const file = await File.downloadFileAsync(
    `${getApiBaseUrl()}/v1/collection/export?format=${format}`,
    new File(Paths.cache, `kitcollective-${date}.${format}`),
    { headers: { Authorization: `Bearer ${accessToken}` }, idempotent: true },
  );
  await Sharing.shareAsync(file.uri, TYPES[format]);
  // The list is the Collector's own; do not leave a copy behind. Android's receiving app may
  // still be reading the file when the sheet closes, so there the cache is left to the system.
  if (Platform.OS === "ios") {
    file.delete();
  }
}
