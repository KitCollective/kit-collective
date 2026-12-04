import { Linking, ScrollView, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { PaywallPlanRow } from "@/premium/paywall-plan-row";
import { PaywallRail } from "@/premium/paywall-rail";
import { paywallSheetStyle } from "@/premium/paywall-sheet-style";
import type { PaywallPlanId, PaywallSheetView } from "@/premium/paywall-view-model";
import { PAYWALL_LEGAL_URLS } from "@/premium/plus-view-model";
import { Button, IconButton, Sheet, Skeleton, Text } from "@/ui";

type PaywallSheetProps = {
  visible: boolean;
  view: PaywallSheetView;
  onDismiss: () => void;
  onSelectPlan: (plan: PaywallPlanId) => void;
  onStartTrial: () => void;
  onBuy: (productId: string) => void;
  onReloadStore: () => void;
  onRestore: () => void;
};

function openLegalUrl(url: string | null) {
  if (url) {
    void Linking.openURL(url);
  }
}

/** KitCollective+: sell the trial, or the plans, with one button. */
export function PaywallSheet({
  visible,
  view,
  onDismiss,
  onSelectPlan,
  onStartTrial,
  onBuy,
  onReloadStore,
  onRestore,
}: PaywallSheetProps) {
  const style = paywallSheetStyle(useKitTheme());
  const { primary } = view;
  const busy = view.restoreDisabled && view.store !== "web";
  const chosen = view.plans.find((plan) => plan.selected);

  const act = () => {
    if (primary?.kind === "trial") {
      onStartTrial();
    } else if (primary?.kind === "reload") {
      onReloadStore();
    } else if (chosen) {
      onBuy(chosen.productId);
    }
  };

  return (
    <Sheet
      visible={visible}
      title={copy.premium.name}
      titleHidden={view.pitch !== null}
      dismissLabel={copy.premium.sheet.close}
      onDismiss={onDismiss}
      testID="paywall-sheet"
    >
      <View style={view.pitch ? style.closeAlone : style.close}>
        <IconButton
          variant="soft"
          icon="close"
          label={copy.premium.sheet.close}
          onPress={onDismiss}
          testID="paywall-close"
        />
      </View>
      {view.pitch ? <PaywallRail /> : null}
      <ScrollView style={style.scroll} contentContainerStyle={style.content}>
        {view.pitch ? (
          <View style={style.pitch}>
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={view.pitch.headline.replace("\n", " ")}
            >
              {view.pitch.headline.split("\n").map((line) => (
                <Text key={line} variant="screenTitle">
                  {line}
                </Text>
              ))}
            </View>
            <Text variant="body" color="contentSecondary">
              {view.pitch.text}
            </Text>
          </View>
        ) : null}
        <View style={style.benefits}>
          {view.benefits.map((benefit) => (
            <Text key={benefit} variant="body">
              {benefit}
            </Text>
          ))}
        </View>
        {view.plans.length > 0 ? (
          <View accessibilityRole="radiogroup" style={style.plans} testID="paywall-prices">
            {view.plans.map((plan) => (
              <PaywallPlanRow key={plan.id} plan={plan} onSelect={() => onSelectPlan(plan.id)} />
            ))}
          </View>
        ) : null}
        {view.store === "loading" && primary?.kind === "buy" ? (
          <View style={style.plans} testID="paywall-prices-loading">
            <Skeleton shape="line" />
            <Skeleton shape="line" />
          </View>
        ) : null}
        {view.message ? (
          <Text variant="body" color="contentSecondary" testID="paywall-store-message">
            {view.message}
          </Text>
        ) : null}
        {view.renewal ? (
          <Text variant="caption" color="contentSecondary" testID="paywall-renewal">
            {view.renewal}
          </Text>
        ) : null}
      </ScrollView>
      <View style={style.footer}>
        {primary?.kind === "trial" ? (
          view.note ? (
            <View testID={view.store === "ready" ? "paywall-prices" : undefined}>
              <Text variant="caption" color="contentSecondary" align="center">
                {view.note}
              </Text>
            </View>
          ) : (
            <Skeleton shape="line" />
          )
        ) : null}
        {view.error ? (
          <Text
            variant="caption"
            color="danger"
            align="center"
            accessibilityRole="alert"
            testID="paywall-error"
          >
            {view.error}
          </Text>
        ) : null}
        {primary ? (
          <Button
            variant="primary"
            label={primary.label}
            loading={primary.loading}
            disabled={primary.disabled}
            testID={primary.kind === "trial" ? "paywall-start-trial" : "paywall-primary"}
            onPress={act}
          />
        ) : null}
        <View style={style.links}>
          <Button
            variant="text"
            label={copy.premium.sheet.restore}
            disabled={view.restoreDisabled}
            testID="paywall-restore"
            onPress={onRestore}
          />
          <Button
            variant="text"
            label={copy.premium.sheet.terms}
            disabled={busy}
            onPress={() => openLegalUrl(PAYWALL_LEGAL_URLS.terms)}
          />
          <Button
            variant="text"
            label={copy.premium.sheet.privacy}
            disabled={busy}
            onPress={() => openLegalUrl(PAYWALL_LEGAL_URLS.privacy)}
          />
        </View>
      </View>
    </Sheet>
  );
}
