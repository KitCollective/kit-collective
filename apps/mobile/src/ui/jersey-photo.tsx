import { type ReactNode, useState } from "react";
import { Image, type ImageSourcePropType, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import {
  type JerseyPhotoVariant,
  jerseyPhotoImageStyle,
  jerseyPhotoStyle,
} from "./jersey-photo-style";
import { Skeleton } from "./skeleton";

export type JerseyPhotoProps = {
  source?: ImageSourcePropType;
  variant?: JerseyPhotoVariant;
  /** Overlaid on the photo. Never a price. */
  children?: ReactNode;
};

export function JerseyPhoto({ source, variant = "tile", children }: JerseyPhotoProps) {
  const theme = useKitTheme();
  const [loading, setLoading] = useState(source !== undefined);

  return (
    <View style={jerseyPhotoStyle(theme, { variant })}>
      {loading ? <Skeleton shape="tile" /> : null}
      {source ? (
        <Image
          source={source}
          resizeMode="cover"
          style={jerseyPhotoImageStyle}
          onLoadEnd={() => setLoading(false)}
        />
      ) : null}
      {children}
    </View>
  );
}
