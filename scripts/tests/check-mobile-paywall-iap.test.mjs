import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkMobilePaywallIap } from "../check-mobile-paywall-iap.mjs";

const compliantPaywall = `
<Button variant="primary" />
<Button variant="text" label="Gendan køb" />
<Button variant="text" label="Vilkår" />
<Button variant="text" label="Privatliv" />
{view.renewal}
`;

const compliantMobilePackage = JSON.stringify({
  dependencies: {
    "react-native-iap": "^12.16.2",
  },
});

const compliantNativeStoreBilling = `
// SAFETY: createStoreBillingClient only loads this module on iOS/Android.
return require("react-native-iap") as IapModule;
`;

const compliantStoreClient = `
// SAFETY: only called when Platform.OS is ios/android.
require("./native-store-billing")
`;

describe("checkMobilePaywallIap", () => {
  it("passes compliant paywall IAP wiring", () => {
    assert.deepEqual(
      checkMobilePaywallIap({
        paywallSource: compliantPaywall,
        mobilePackageJson: compliantMobilePackage,
        nativeStoreBillingSource: compliantNativeStoreBilling,
        storeBillingClientSource: compliantStoreClient,
      }),
      [],
    );
  });

  it("fails when mobile package.json omits react-native-iap", () => {
    const violations = checkMobilePaywallIap({
      paywallSource: compliantPaywall,
      mobilePackageJson: JSON.stringify({ dependencies: {} }),
      nativeStoreBillingSource: compliantNativeStoreBilling,
      storeBillingClientSource: compliantStoreClient,
    });
    assert.ok(violations.some((line) => line.includes("react-native-iap")));
  });

  it("fails when native store billing omits react-native-iap require", () => {
    const violations = checkMobilePaywallIap({
      paywallSource: compliantPaywall,
      mobilePackageJson: compliantMobilePackage,
      nativeStoreBillingSource: "// SAFETY: stub without IAP module",
      storeBillingClientSource: compliantStoreClient,
    });
    assert.ok(violations.some((line) => line.includes("react-native-iap")));
  });

  const violationsFor = (paywallSource) =>
    checkMobilePaywallIap({
      paywallSource,
      mobilePackageJson: compliantMobilePackage,
      nativeStoreBillingSource: compliantNativeStoreBilling,
      storeBillingClientSource: compliantStoreClient,
    });

  it("fails when Restore is not a text link", () => {
    const source = compliantPaywall.replace('variant="text" label="Gendan', 'label="Gendan');
    assert.ok(violationsFor(source).some((line) => line.includes("Gendan køb")));
  });

  it("fails when a second buy button appears", () => {
    const source = `${compliantPaywall}<Button variant="primary" />`;
    assert.ok(violationsFor(source).some((line) => line.includes("exactly one primary")));
  });

  it("fails when the renewal terms are gone", () => {
    const source = compliantPaywall.replace("{view.renewal}", "");
    assert.ok(violationsFor(source).some((line) => line.includes("renewal")));
  });

  it("fails when hardcoded kroner appears in paywall", () => {
    const violations = checkMobilePaywallIap({
      paywallSource: `${compliantPaywall}\n29 kr`,
      mobilePackageJson: compliantMobilePackage,
      nativeStoreBillingSource: compliantNativeStoreBilling,
      storeBillingClientSource: compliantStoreClient,
    });
    assert.ok(violations.some((line) => line.includes("hardcoded")));
  });

  it("fails when native require lacks SAFETY justification", () => {
    const violations = checkMobilePaywallIap({
      paywallSource: compliantPaywall,
      mobilePackageJson: compliantMobilePackage,
      nativeStoreBillingSource: compliantNativeStoreBilling,
      storeBillingClientSource: 'require("./native-store-billing")',
    });
    assert.ok(violations.some((line) => line.includes("SAFETY")));
  });
});
