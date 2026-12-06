import { usePathname } from "expo-router";
import { View } from "react-native";
import { Appear } from "@/inbox/appear";
import { bidCardStyle } from "@/inbox/bid-card-style";
import type { BidCardState } from "@/inbox/thread-view-model";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { sendBidHrefReturningTo } from "@/search/send-bid-return";
import { Icon, JerseyPhoto, Pressable, Text } from "@/ui";
import { type ButtonVariant, buttonStyle } from "@/ui/button-style";
import { useLargeText } from "@/ui/use-large-text";

type BidCardProps = {
  card: BidCardState;
  /** testID suffix: the Bud's message id. */
  messageId: string;
  /** The jersey photo, already resolved to a full URL. */
  thumbUri: string | null;
  imageHeaders?: Record<string, string>;
  /** The Collector answered it just now: the status fades in where the buttons were. */
  justAnswered?: boolean;
  /** Accepter and Afvis show only for an incoming pending Bud. */
  incomingPending: boolean;
  onAccept?: () => void;
  onDecline?: () => void;
  onNavigate: (href: string) => void;
};

/** A Bud's buttons name the Bud they answer to a screen reader. */
function BidAction({
  label,
  spokenName,
  variant,
  testID,
  onPress,
}: {
  label: string;
  spokenName: string;
  variant: ButtonVariant;
  testID: string;
  onPress?: () => void;
}) {
  const style = buttonStyle(useKitTheme(), { variant, state: "rest" });

  return (
    <Pressable testID={testID} accessibilityLabel={spokenName} onPress={onPress}>
      <View style={style.container}>
        <Text variant="label" color={style.labelColor} align="center">
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** A Bud in the thread: the jersey with its print, who bids what, and the answer. */
export function BidCard({
  card,
  messageId,
  thumbUri,
  imageHeaders,
  justAnswered = false,
  incomingPending,
  onAccept,
  onDecline,
  onNavigate,
}: BidCardProps) {
  const pathname = usePathname();
  const { largeText } = useLargeText();
  const style = bidCardStyle(useKitTheme(), {
    align: card.align,
    waiting: incomingPending,
    largeText,
  });
  const jersey = card.jersey;
  const jerseyHref = jersey?.href ?? null;
  const sendNewBidHref = card.sendNewBidHref;

  const jerseyBlock = jersey ? (
    <>
      {thumbUri || jerseyHref ? (
        <View style={style.photoFrame}>
          <View style={style.photoShift}>
            <JerseyPhoto
              variant="hero"
              source={thumbUri ? { uri: thumbUri, headers: imageHeaders } : undefined}
            />
          </View>
        </View>
      ) : null}
      <View style={style.jersey}>
        <Text variant="heading" numberOfLines={2}>
          {jersey.title}
        </Text>
        <Text variant="caption" color="contentSecondary" numberOfLines={1}>
          {jersey.meta}
        </Text>
        {jersey.unavailableLabel ? (
          <Text
            testID={`bid-card-unavailable-${messageId}`}
            variant="caption"
            color="contentSecondary"
          >
            {jersey.unavailableLabel}
          </Text>
        ) : null}
      </View>
    </>
  ) : null;

  return (
    <View testID="bid-card" style={style.card}>
      {jersey && jerseyHref ? (
        <Pressable
          testID={`bid-card-jersey-${messageId}`}
          accessibilityLabel={card.accessibility.jerseyRow ?? undefined}
          onPress={() => onNavigate(jerseyHref)}
        >
          <View>{jerseyBlock}</View>
        </Pressable>
      ) : jersey ? (
        <View testID={`bid-card-jersey-${messageId}`}>{jerseyBlock}</View>
      ) : null}

      <View accessible accessibilityLabel={card.accessibility.card} style={style.body}>
        <View style={style.amountRow}>
          <View style={style.whoLine}>
            <Text variant="caption" color="contentSecondary">
              {card.whoLine}
            </Text>
          </View>
          <Text variant="numberXl">{copy.inbox.amount(card.amount)}</Text>
        </View>
        {card.bidNote ? (
          <Text testID={`bid-card-note-${messageId}`} variant="body">
            {card.bidNote}
          </Text>
        ) : null}
        {card.status ? (
          <Appear active={justAnswered}>
            <View testID={`bid-card-status-${card.status.kind}`} style={style.statusRow}>
              {card.status.kind === "accepted" ? (
                <Icon name="checkmark-circle" color="success" />
              ) : null}
              <Text
                variant="label"
                color={card.status.kind === "accepted" ? "contentPrimary" : "contentSecondary"}
              >
                {card.status.label}
              </Text>
            </View>
          </Appear>
        ) : null}
      </View>

      {incomingPending ? (
        <View style={style.actions}>
          <View style={style.action}>
            <BidAction
              testID={`bid-card-decline-${messageId}`}
              label={copy.inbox.bidCard.decline}
              spokenName={card.accessibility.decline}
              variant="secondary"
              onPress={onDecline}
            />
          </View>
          <View style={style.action}>
            <BidAction
              testID={`bid-card-accept-${messageId}`}
              label={copy.inbox.bidCard.accept}
              spokenName={card.accessibility.accept}
              variant="primary"
              onPress={onAccept}
            />
          </View>
        </View>
      ) : null}

      {sendNewBidHref ? (
        <View style={style.actions}>
          <View style={style.action}>
            <BidAction
              testID={`bid-card-send-new-bid-${messageId}`}
              label={copy.inbox.bidCard.sendNewBid}
              spokenName={card.accessibility.sendNewBid}
              variant="secondary"
              // Send bud returns to this thread after the send, not to Søg (KIT-413).
              onPress={() => onNavigate(sendBidHrefReturningTo(sendNewBidHref, pathname))}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}
