import { copy } from "@/locales";
import type { StoreBillingClient } from "./store-billing.js";

type PlatformOs = "ios" | "android" | "web" | "windows" | "macos";

/** No store to talk to: web, and Expo Go, which ships without the in-app purchase native code. */
class WebStoreBillingClient implements StoreBillingClient {
  readonly iapAvailable = false;

  async fetchProductPrices(): Promise<never[]> {
    return [];
  }

  async purchaseProduct(): Promise<never> {
    throw new Error(getWebIapUnavailableMessage());
  }

  async restorePurchases(): Promise<null> {
    throw new Error(getWebIapUnavailableMessage());
  }
}

let testOverride: StoreBillingClient | null = null;
let testPlatformOs: PlatformOs | null = null;

export function setStoreBillingClientForTests(client: StoreBillingClient | null): void {
  testOverride = client;
}

export function setPlatformOsForTests(os: PlatformOs | null): void {
  testPlatformOs = os;
}

function resolvePlatformOs(): PlatformOs {
  if (testPlatformOs !== null) {
    return testPlatformOs;
  }

  // SAFETY: createStoreBillingClient only reads Platform.OS when no test override is active.
  const { Platform } = require("react-native") as typeof import("react-native");
  return Platform.OS;
}

let testExpoGo: boolean | null = null;

export function setExpoGoForTests(expoGo: boolean | null): void {
  testExpoGo = expoGo;
}

/**
 * Loading `react-native-iap` in Expo Go throws (its NitroModules native module is not there), so
 * the native billing module must not even be required there.
 */
function runsInExpoGo(): boolean {
  if (testExpoGo !== null) {
    return testExpoGo;
  }

  try {
    // SAFETY: require returns expo-constants' own module shape; vitest cannot load it and lands in catch.
    const constants = require("expo-constants") as typeof import("expo-constants");
    return constants.default.executionEnvironment === constants.ExecutionEnvironment.StoreClient;
  } catch {
    return false;
  }
}

export function getWebIapUnavailableMessage(): string {
  return copy.premium.errors.webUnavailable;
}

export function createStoreBillingClient(): StoreBillingClient {
  if (testOverride) {
    return testOverride;
  }

  if (resolvePlatformOs() === "web" || runsInExpoGo()) {
    return new WebStoreBillingClient();
  }

  return createNativeStoreBillingClient();
}

function createNativeStoreBillingClient(): StoreBillingClient {
  // SAFETY: only called when Platform.OS is ios/android; sibling module exports NativeStoreBillingClient.
  const { NativeStoreBillingClient } =
    require("./native-store-billing") as typeof import("./native-store-billing");
  return new NativeStoreBillingClient();
}
