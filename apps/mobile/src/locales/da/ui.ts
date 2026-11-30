import type { BrandMarkProvider } from "@/components/brand-mark";

const brandNames: Record<BrandMarkProvider, string> = {
  google: "Google",
  facebook: "Facebook",
  apple: "Apple",
};

export const ui = {
  sheet: {
    back: "Tilbage",
    close: "Luk",
  },
  toast: {
    retry: "Prøv igen",
  },
  jerseyTile: {
    private: "Privat",
  },
  brandNames,
};
