type BrandLogoProps = {
  variant: "wordmark" | "lockup";
  className?: string;
};

const FILE = {
  wordmark: "/assets/kitcollective-wordmark-black.svg",
  lockup: "/assets/kitcollective-lockup-black.svg",
} as const;

/**
 * KitCollective product logo (brand kit v2.0, "Skjoldet").
 * Admin is light-only: black wordmark / black lockup.
 * The kit files are outlines, so they are shown as images from `public/assets/`.
 */
export function BrandLogo({ variant, className }: BrandLogoProps) {
  const classes = ["brand-logo", `brand-logo--${variant}`, className].filter(Boolean).join(" ");
  return <img className={classes} src={FILE[variant]} alt="KitCollective" />;
}
