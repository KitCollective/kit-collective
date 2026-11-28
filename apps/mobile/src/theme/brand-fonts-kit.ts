import { Archivo_800ExtraBold } from "@expo-google-fonts/archivo";
import { IBMPlexSans_600SemiBold } from "@expo-google-fonts/ibm-plex-sans";
import {
  SairaExtraCondensed_600SemiBold,
  SairaExtraCondensed_800ExtraBold,
} from "@expo-google-fonts/saira-extra-condensed";
import { useFonts } from "expo-font";

/**
 * Trøjerummet faces (docs/design-system.md, Revision 2026-11-28). Loaded apart from the
 * brand and numeral faces, so a failure here cannot take those down.
 */
export function useKitFonts() {
  return useFonts({
    Archivo_800ExtraBold,
    IBMPlexSans_600SemiBold,
    SairaExtraCondensed_600SemiBold,
    SairaExtraCondensed_800ExtraBold,
  });
}
