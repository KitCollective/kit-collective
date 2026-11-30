import { useKitTheme } from "@/kit-theme";
import LockupBlack from "../../assets/brand/kitcollective-lockup-black.svg";
import LockupWhite from "../../assets/brand/kitcollective-lockup-white.svg";

/** The smallest width the brand allows; the files are 2592 by 480. */
const width = 132;
const height = width * (480 / 2592);

/** The lockup: black on a light canvas, white on a dark one. */
export function Lockup() {
  const theme = useKitTheme();
  const Mark = theme.scheme === "dark" ? LockupWhite : LockupBlack;
  return <Mark width={width} height={height} accessibilityLabel="KitCollective" />;
}
