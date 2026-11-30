import { Linking, ScrollView, View } from "react-native";
import { useKitTheme } from "@/kit-theme";
import { PaywallPlanRow } from "@/premium/paywall-plan-row";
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

/** KitCollective+: start the trial, or buy a plan, with one button. */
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
      title="KitCollective+"
      dismissLabel="Luk"
      onDismiss={onDismiss}
      testID="paywall-sheet"
    >
      <View style={style.close}>
        <IconButton icon="close" label="Luk" onPress={onDismiss} testID="paywall-close" />
      </View>
      <ScrollView style={style.scroll} contentContainerStyle={style.content}>
        <View style={style.benefits}>
          {view.benefits.map((benefit) => (
            <Text key={benefit} variant="body">
              {benefit}
            </Text>
          ))}
        </View>
        {view.timeline.length > 0 ? (
          <View style={style.timeline}>
            {view.timeline.map((line, index) => (
              <View
                key={line.label}
                accessible
                accessibilityLabel={`${line.label}, ${line.text}`}
                style={[style.step, index === 0 ? style.stepNow : style.stepLater]}
              >
                <View style={style.stepText}>
                  <Text variant="headingSm">{line.label}</Text>
                  <Text variant="caption" color="contentSecondary">
                    {line.text}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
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
            label="Gendan køb"
            disabled={view.restoreDisabled}
            testID="paywall-restore"
            onPress={onRestore}
          />
          <Button
            variant="text"
            label="Vilkår"
            disabled={busy}
            onPress={() => openLegalUrl(PAYWALL_LEGAL_URLS.terms)}
          />
          <Button
            variant="text"
            label="Privatliv"
            disabled={busy}
            onPress={() => openLegalUrl(PAYWALL_LEGAL_URLS.privacy)}
          />
        </View>
      </View>
    </Sheet>
  );
}
