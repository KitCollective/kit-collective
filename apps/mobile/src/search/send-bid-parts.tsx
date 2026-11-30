import type { ReactNode } from "react";
import { type ImageSourcePropType, StyleSheet, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { JerseyPhoto, Text } from "@/ui";
import { sendBidStyle } from "./send-bid-style";
import type { SendBidSummary } from "./send-bid-summary";

/** The jersey the Bud is about, small, with a hairline under it. */
export function SendBidSummaryRow({
  summary,
  photo,
}: {
  summary: SendBidSummary;
  photo?: ImageSourcePropType;
}) {
  const style = sendBidStyle(useKitTheme());

  return (
    <View
      accessible
      accessibilityLabel={[summary.title, summary.season, summary.facts, summary.byline].join(", ")}
      style={[style.summary, styles.hairline]}
    >
      <JerseyPhoto source={photo} variant="thumb" />
      <View style={style.text}>
        <Text variant="heading" numberOfLines={1}>
          {summary.title}
        </Text>
        <Text variant="caption" color="contentSecondary" numberOfLines={1}>
          {summary.facts}
        </Text>
        <Text variant="caption" color="contentSecondary" numberOfLines={1}>
          {summary.byline}
        </Text>
      </View>
      <Text variant="seasonSm">{summary.season}</Text>
    </View>
  );
}

/** Where the amount stands, centred. */
export function SendBidAmount({ children }: { children: ReactNode }) {
  const style = sendBidStyle(useKitTheme());

  return <View style={style.amount}>{children}</View>;
}

export function SendBidNotice({ text, failed }: { text: string; failed: boolean }) {
  return (
    <View accessibilityLiveRegion="polite">
      <Text
        variant="caption"
        color={failed ? "danger" : "contentSecondary"}
        align="center"
        testID={failed ? "bid-error" : undefined}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ hairline: { borderBottomWidth: StyleSheet.hairlineWidth } });
