import { createContext, type ReactNode, useContext, useMemo } from "react";
import { Platform } from "react-native";
import {
  type ResolvedTypeRoles,
  resolveTypeRoles as resolveTypeRolesBase,
} from "@/theme/brand-fonts-resolve";

export {
  resolveFontFamily,
  resolveTypeRoles,
} from "@/theme/brand-fonts-resolve";

type BrandFontsState = {
  brandEnabled: boolean;
  /** Saira Extra Condensed loads in its own useFonts call and can fail on its own. */
  numeralEnabled: boolean;
  /** The Trøjerummet faces load on their own, so they cannot take the old ones down. */
  kitEnabled: boolean;
};

const BrandFontsContext = createContext<BrandFontsState>({
  brandEnabled: true,
  numeralEnabled: true,
  kitEnabled: true,
});

type BrandFontsProviderProps = {
  enabled: boolean;
  /** Defaults to `enabled`. */
  numeralEnabled?: boolean;
  /** Defaults to `enabled`. */
  kitEnabled?: boolean;
  children: ReactNode;
};

function getNativeSystemFallback(): string {
  return (
    Platform.select({
      web: "system-ui",
      ios: "System",
      android: "sans-serif",
      default: "system-ui",
    }) ?? "system-ui"
  );
}

export function BrandFontsProvider({
  enabled,
  numeralEnabled = enabled,
  kitEnabled = enabled,
  children,
}: BrandFontsProviderProps) {
  const value = useMemo(
    () => ({ brandEnabled: enabled, numeralEnabled, kitEnabled }),
    [enabled, numeralEnabled, kitEnabled],
  );
  return <BrandFontsContext.Provider value={value}>{children}</BrandFontsContext.Provider>;
}

export function useBrandFontsEnabled(): boolean {
  return useContext(BrandFontsContext).brandEnabled;
}

export function useKitFontsEnabled(): boolean {
  return useContext(BrandFontsContext).kitEnabled;
}

export function useTypography(): ResolvedTypeRoles {
  const { brandEnabled, numeralEnabled } = useContext(BrandFontsContext);
  const systemFallback = getNativeSystemFallback();
  return useMemo(
    () => resolveTypeRolesBase(brandEnabled, systemFallback, numeralEnabled),
    [brandEnabled, numeralEnabled, systemFallback],
  );
}
