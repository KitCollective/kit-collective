import type { ReactNode } from "react";
import { type ImageSourcePropType, StyleSheet, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Button, Icon, JerseyPhoto, Text } from "@/ui";
import { adjustedBidAmount, BID_AMOUNT_STEPS } from "./bid-rules";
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
        <Text variant="heading" numberOfLines={2}>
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

/** Where the amount stands, centred, with what adjusts the bid under it. */
export function SendBidAmount({ children }: { children: ReactNode }) {
  const style = sendBidStyle(useKitTheme());

  return <View style={style.amount}>{children}</View>;
}

/** The three chips that move the typed amount. They never set one of their own. */
export function SendBidChips({
  amount,
  disabled,
  onChangeAmount,
}: {
  amount: string;
  disabled: boolean;
  onChangeAmount: (amount: string) => void;
}) {
  const style = sendBidStyle(useKitTheme());

  return (
    <View style={style.chips}>
      {BID_AMOUNT_STEPS.map((step) => {
        const next = adjustedBidAmount(amount, step);
        return (
          <Button
            key={step}
            size="compact"
            label={copy.search.bid.chip(step)}
            spokenName={copy.search.bid.chipName(step)}
            testID={`bid-adjust-${step < 0 ? "minus" : "plus"}-${Math.abs(step)}`}
            disabled={disabled || next === null}
            onPress={() => {
              if (next !== null) onChangeAmount(next);
            }}
          />
        );
      })}
    </View>
  );
}

/** The optional Bid note on one line, with Ret. */
export function SendBidNoteRow({
  note,
  disabled,
  onEdit,
}: {
  note: string;
  disabled: boolean;
  onEdit: () => void;
}) {
  const style = sendBidStyle(useKitTheme());

  return (
    <View style={[style.note, styles.hairlines]}>
      <Icon name="chatbubble-outline" color="contentSecondary" />
      <View style={style.noteText}>
        <Text
          testID="bid-note"
          variant="body"
          color={note ? "contentPrimary" : "contentSecondary"}
          numberOfLines={1}
        >
          {note || copy.search.bid.noteEmpty}
        </Text>
      </View>
      <Button
        size="compact"
        label={copy.search.bid.noteEdit}
        spokenName={copy.search.bid.noteEditName}
        testID="bid-note-edit"
        disabled={disabled}
        onPress={onEdit}
      />
    </View>
  );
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

const styles = StyleSheet.create({
  hairline: { borderBottomWidth: StyleSheet.hairlineWidth },
  hairlines: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
