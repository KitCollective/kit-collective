import { formatCatalogMissBannerMessage } from "@/capture/catalogMissHint";
import { Banner } from "@/ui";

type ConfirmVisionSlotProps = {
  catalogMiss?: boolean;
  catalogMissHint?: string | null;
};

/**
 * What is left of the Vision slot after the Identity block took over the identity result: the
 * catalog-miss note. Renders nothing otherwise; grouping lives on the bulk overview, not here.
 */
export function ConfirmVisionSlot({
  catalogMiss = false,
  catalogMissHint = null,
}: ConfirmVisionSlotProps) {
  return catalogMiss ? <Banner title={formatCatalogMissBannerMessage(catalogMissHint)} /> : null;
}
