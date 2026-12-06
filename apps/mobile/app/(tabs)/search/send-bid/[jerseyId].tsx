import { type Href, useLocalSearchParams, useNavigation, useRoute, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, type TextInputInstance } from "react-native";
import { BiddingFetchError, fetchPeerJersey, sendBid } from "@/api/bidding";
import { resolvePhotoUrl } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { BidNoteSheet } from "@/search/bid-note-sheet";
import { normalizeBidAmountInput, sendBidButton, sendBidRequest } from "@/search/bid-rules";
import { rememberBidSent } from "@/search/bid-sent-handoff";
import { routeIndexIn, sitsDirectlyAboveForeignJerseyOf } from "@/search/foreign-jersey-route";
import { DockedBody, SearchDock } from "@/search/search-dock";
import { SearchScroll } from "@/search/search-section";
import { SearchFailureBanner, SearchLoading, SearchNotice } from "@/search/search-states";
import { sendBidDockBottomPadding } from "@/search/send-bid-layout";
import {
  SendBidAmount,
  SendBidChips,
  SendBidNoteRow,
  SendBidNotice,
  SendBidSummaryRow,
} from "@/search/send-bid-parts";
import { sendBidExit } from "@/search/send-bid-return";
import { buildSendBidSummary, sendBidNotice } from "@/search/send-bid-summary";
import { useSearchLoad } from "@/search/use-search-load";
import { useStableSafeAreaInsets } from "@/theme/use-stable-safe-area-insets";
import { AmountField, Button, DrillHeader, Screen } from "@/ui";
import { useLargeText } from "@/ui/use-large-text";

export default function SendBidScreen() {
  const { jerseyId, returnTo } = useLocalSearchParams<{
    jerseyId: string;
    returnTo?: string | string[];
  }>();
  const router = useRouter();
  const { accessToken } = useAuth();
  const insets = useStableSafeAreaInsets();
  const { largeText } = useLargeText();
  const navigation = useNavigation();
  const route = useRoute();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const amountInput = useRef<TextInputInstance>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      return { jersey: await fetchPeerJersey(accessToken ?? "", jerseyId ?? "") };
    } catch (caught) {
      if (caught instanceof BiddingFetchError && caught.status === 404) {
        return { jersey: null };
      }
      throw caught;
    }
  }, [accessToken, jerseyId]);
  const { value, loading, failure, reload } = useSearchLoad(load, Boolean(accessToken && jerseyId));
  const peerJersey = value?.jersey ?? null;

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSubscription = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  // The detail of this jersey is what back returns to. From an Indbakke thread (Send nyt bud) it
  // is not, and the Toast must not wait for a later visit to the detail.
  const [landsOnJerseyDetail] = useState(() => {
    // Read during the first render, the state may not list this route yet (routeIndexIn).
    const state = navigation.getState();
    return (
      !!state &&
      !!jerseyId &&
      sitsDirectlyAboveForeignJerseyOf(
        state.routes,
        routeIndexIn(state.routes, route.key),
        jerseyId,
      )
    );
  });

  // The number pad and the note's text keyboard take turns.
  const openNote = () => {
    Keyboard.dismiss();
    setNoteOpen(true);
  };
  const showNumberPad = () => amountInput.current?.focus();
  const closeNote = () => {
    setNoteOpen(false);
    // Only iOS says when the Modal has left; elsewhere the next frame is after it.
    if (Platform.OS !== "ios") {
      requestAnimationFrame(showNumberPad);
    }
  };

  const submitButton = sendBidButton(amount);
  const canSubmit = !submitButton.disabled && !submitting;

  const handleSendBid = async () => {
    if (!accessToken || !jerseyId || !canSubmit) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await sendBid(accessToken, jerseyId, sendBidRequest(amount, note));
      const exit = sendBidExit(returnTo);
      if (exit.kind === "back") {
        // The detail under this screen shows the Toast once, when it regains focus.
        if (peerJersey && landsOnJerseyDetail) {
          rememberBidSent(jerseyId, peerJersey.ownerHandle);
        }
        router.back();
      } else {
        // Send nyt bud: pop Send bud off the Søg stack, then show the thread it was tapped in. The
        // thread has no detail waiting for the Toast, so nothing is remembered.
        router.back();
        // SAFETY: sendBidExit only returns a single-slash in-app path, which Href accepts as a string.
        router.navigate(exit.href as Href);
      }
    } catch (caught) {
      if (caught instanceof BiddingFetchError) {
        setError(copy.search.bid.failedStillOpen);
      } else {
        setError(copy.search.bid.failed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <DrillHeader
      title={copy.search.bid.send}
      backLabel={copy.search.back}
      onBack={() => router.back()}
      action={
        // The number pad has no return key.
        keyboardVisible
          ? {
              icon: "chevron-down",
              label: copy.search.bid.keyboardDone,
              testID: "bid-keyboard-done",
              onPress: Keyboard.dismiss,
            }
          : undefined
      }
    />
  );

  if (!peerJersey) {
    return (
      <Screen testID="send-bid-unavailable">
        {header}
        {loading ? (
          <SearchLoading />
        ) : failure ? (
          <SearchFailureBanner
            failure={failure}
            onRetry={reload}
            title={copy.search.jersey.failedTitle}
          />
        ) : (
          <SearchNotice title={copy.search.notFoundTitle} body={copy.search.jersey.notFoundBody} />
        )}
      </Screen>
    );
  }

  const primaryPhoto = peerJersey.photos[0];
  const notice = sendBidNotice({ ownerHandle: peerJersey.ownerHandle, error });
  // With large text the explaining sentence would eat the screen above the button: it scrolls with
  // the form. An error stays by the button, where it is seen.
  const noticeInScroll = largeText && !notice.failed;

  return (
    <Screen testID="send-bid">
      {header}
      <DockedBody>
        <SearchScroll dismissKeyboardOnDrag>
          <SendBidSummaryRow
            summary={buildSendBidSummary(peerJersey)}
            photo={
              primaryPhoto
                ? {
                    uri: resolvePhotoUrl(primaryPhoto.photoUrl),
                    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
                  }
                : undefined
            }
          />
          <SendBidAmount>
            <AmountField
              ref={amountInput}
              testID="bid-amount"
              label={copy.search.bid.yourBid}
              unit={copy.search.bid.unit}
              value={amount}
              onChangeValue={(text) => setAmount(normalizeBidAmountInput(text))}
              autoFocus
            />
            <SendBidChips amount={amount} disabled={submitting} onChangeAmount={setAmount} />
            <SendBidNoteRow note={note} disabled={submitting} onEdit={openNote} />
            {noticeInScroll ? <SendBidNotice {...notice} /> : null}
          </SendBidAmount>
        </SearchScroll>
        <SearchDock
          hairline={false}
          bottomPadding={sendBidDockBottomPadding(keyboardVisible, insets.bottom, false)}
        >
          {noticeInScroll ? null : <SendBidNotice {...notice} />}
          <Button
            label={submitButton.label}
            testID="bid-submit"
            loading={submitting}
            disabled={!canSubmit}
            onPress={() => void handleSendBid()}
          />
        </SearchDock>
      </DockedBody>
      <BidNoteSheet
        visible={noteOpen}
        note={note}
        onSave={(next) => {
          setNote(next);
          closeNote();
        }}
        onDismiss={closeNote}
        onModalHide={showNumberPad}
      />
    </Screen>
  );
}
