import type {
  Entitlement,
  IdentityLinkedProvider,
  IdentityMe,
  IdentitySession,
  Offer,
} from "@kit/api-contract";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";
import Toast from "react-native-toast-message";
import { onAccountSuspended } from "@/api/api-fetch";
import { fetchBillingOffer, startNestTrial } from "@/api/billing";
import {
  fetchCookieConsent,
  fetchCurrentUser,
  fetchPrefs,
  loginSocial,
  verifySignInCode,
} from "@/api/identity";
import { sessionFromLaunchArguments } from "@/auth/e2e-session";
import { requestNativeIdToken } from "@/auth/native-id-token";
import { restoreSession } from "@/auth/restore-session";
import { clearSession, loadSession, saveSession } from "@/auth/session";
import { suspendedSessionEnd } from "@/auth/suspended-session";
import { loadAnalysisIfConsented } from "@/consent/analysis-loader";
import { SUPPORT_EMAIL } from "@/links/legal-links";
import { pushDevice } from "@/notify/push";
import { createPaywallRunner, type PaywallActivity } from "@/premium/paywall-activity";
import {
  loadPaywallOfferState,
  type PaywallOfferState,
  purchasePaywallProduct,
  restorePaywallPurchases,
} from "@/premium/paywall-offer";
import { PaywallSheet } from "@/premium/paywall-sheet";
import {
  buildPaywallSheetView,
  isStorePriceLoading,
  type PaywallPlanId,
} from "@/premium/paywall-view-model";
import {
  type PlusAccessState,
  resolvePaywallBody,
  resolvePlusAccessState,
  type TrialTerms,
} from "@/premium/plus-view-model";
import { startTrialFromPaywall } from "@/premium/start-trial";
import { resetAddSession } from "@/session/addSession";
import { useAppearanceOptional } from "@/theme/appearance";

type AuthContextValue = {
  user: IdentityMe | null;
  accessToken: string | null;
  entitlement: Entitlement | null;
  isLoading: boolean;
  /** A session is stored, but the API could not confirm it at launch. */
  restoreFailed: boolean;
  retryRestore: () => void;
  signInSocial: (provider: IdentityLinkedProvider) => Promise<void>;
  /** Signs in (or registers) with the six-digit code mailed to the address. */
  signInWithCode: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  /** `true` only when the Collector already has Plus. Otherwise it opens the paywall Sheet and never starts a trial. */
  requestPremiumAccess: () => Promise<boolean>;
  /** Opens the KitCollective+ sheet directly (a mail link), without the entitlement check. */
  openPaywall: () => Promise<void>;
  closePaywall: () => void;
  plus: {
    accessState: PlusAccessState;
    offer: TrialTerms | null;
    /** The monthly store price, `null` until the store answers. */
    monthPrice: string | null;
    /** False once the store has answered, with or without a price. */
    priceLoading: boolean;
    /** Loads Offer and the store prices, for a screen that shows them before any tap. */
    loadTerms: () => void;
    openPaywall: () => Promise<void>;
  };
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function hydrateUser(session: IdentitySession): Promise<IdentityMe> {
  return fetchCurrentUser(session.accessToken);
}

async function hydrateConsent(accessToken: string): Promise<void> {
  try {
    const consent = await fetchCookieConsent(accessToken);
    loadAnalysisIfConsented(consent);
  } catch {
    loadAnalysisIfConsented(null);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<IdentitySession | null>(null);
  const [user, setUser] = useState<IdentityMe | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallActivity, setPaywallActivity] = useState<PaywallActivity>({ status: "idle" });
  const [runPaywallAction] = useState(() => createPaywallRunner(setPaywallActivity));
  const [selectedPlan, setSelectedPlan] = useState<PaywallPlanId>("year");
  // Null until the store has answered.
  const [paywallOffer, setPaywallOffer] = useState<PaywallOfferState | null>(null);
  const [storeFailed, setStoreFailed] = useState(false);
  const [billingOffer, setBillingOffer] = useState<Offer | null>(null);
  const offerRequest = useRef<Promise<Offer | null> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  // The setter is stable; the context object is not, and must not restore the session again.
  const setAppearance = useAppearanceOptional()?.setAppearance;

  // biome-ignore lint/correctness/useExhaustiveDependencies: restoreAttempt is the retry trigger, not a value read.
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const restored = await restoreSession({
        // A Device flow can ask for a session at launch (e2e-session.ts); null in every other build.
        readSession: async () => (await loadSession()) ?? (await sessionFromLaunchArguments()),
        fetchUser: fetchCurrentUser,
        deleteSession: clearSession,
      });
      if (!active) {
        return;
      }
      if (restored.status !== "signed-in") {
        setRestoreFailed(restored.status === "unreachable");
        setIsLoading(false);
        return;
      }

      const { session: stored, user: profile } = restored;
      setSession(stored);
      setUser(profile);
      try {
        await hydrateConsent(stored.accessToken);
        if (setAppearance) {
          const prefs = await fetchPrefs(stored.accessToken);
          if (active) {
            setAppearance(prefs.appearance);
          }
        }
      } catch {
        // The Collector is signed in; without prefs the app keeps the system appearance.
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [setAppearance, restoreAttempt]);

  const retryRestore = useCallback(() => {
    setRestoreFailed(false);
    setIsLoading(true);
    setRestoreAttempt((attempt) => attempt + 1);
  }, []);

  const applySession = useCallback(
    async (next: IdentitySession) => {
      const profile = await hydrateUser(next);
      await saveSession(next);
      // A fresh sign-in replaces a session the launch could not confirm.
      setRestoreFailed(false);
      setSession(next);
      setUser(profile);
      await hydrateConsent(next.accessToken);
      if (setAppearance) {
        const prefs = await fetchPrefs(next.accessToken);
        setAppearance(prefs.appearance);
      }
    },
    [setAppearance],
  );

  const signInSocial = useCallback(
    async (provider: IdentityLinkedProvider) => {
      const idToken = await requestNativeIdToken(provider);
      const next = await loginSocial(provider, idToken);
      await applySession(next);
    },
    [applySession],
  );

  const signInWithCode = useCallback(
    async (email: string, code: string) => {
      const next = await verifySignInCode(email, code);
      await applySession(next);
    },
    [applySession],
  );

  const signOut = useCallback(async () => {
    // Before the session goes: only its owner can drop this phone.
    await pushDevice.unregister((await loadSession())?.accessToken ?? null);
    await clearSession();
    resetAddSession();
    setSession(null);
    setUser(null);
  }, []);

  // Staff suspended the account while it was signed in: sign out and say so, once (ticket 29).
  const suspendedEnd = useRef(
    suspendedSessionEnd({
      signOut: () => signOutRef.current(),
      show: (notice) =>
        Toast.show({
          type: "error",
          position: "bottom",
          text1: notice.title,
          text2: notice.message,
        }),
      supportEmail: SUPPORT_EMAIL,
    }),
  );
  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;
  useEffect(() => onAccountSuspended(() => void suspendedEnd.current.run()), []);
  // A new session can be told again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the session is the trigger, not a value read.
  useEffect(() => {
    if (session) {
      suspendedEnd.current.reset();
    }
  }, [session]);

  const refreshUser = useCallback(async () => {
    if (!session) {
      return;
    }

    const profile = await fetchCurrentUser(session.accessToken);
    setUser(profile);
  }, [session]);

  const accessToken = session?.accessToken ?? null;

  const closePaywall = useCallback(() => {
    setPaywallOpen(false);
    // A purchase still in progress stays so, and keeps a second one out.
    setPaywallActivity((activity) => (activity.status === "busy" ? activity : { status: "idle" }));
  }, []);

  // A new session starts without the last Collector's Offer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the token is the trigger, not a value read.
  useEffect(() => {
    offerRequest.current = null;
    setBillingOffer(null);
  }, [accessToken]);

  const loadBillingOffer = useCallback((): Promise<Offer | null> => {
    if (!accessToken) {
      return Promise.resolve(null);
    }
    offerRequest.current ??= fetchBillingOffer(accessToken)
      .then((loaded) => {
        setBillingOffer(loaded);
        return loaded;
      })
      .catch(() => {
        // Without Offer the trial counts as used; the next ask tries again.
        offerRequest.current = null;
        return null;
      });
    return offerRequest.current;
  }, [accessToken]);

  const loadStorePrices = useCallback(async () => {
    setStoreFailed(false);
    try {
      setPaywallOffer(await loadPaywallOfferState());
    } catch {
      setPaywallOffer(null);
      setStoreFailed(true);
    }
  }, []);

  const loadTerms = useCallback(() => {
    void loadBillingOffer();
    void loadStorePrices();
  }, [loadBillingOffer, loadStorePrices]);

  /** Offer decides the body (trial or buy), so it is read before the Sheet shows. Prices follow. */
  const openPaywall = useCallback(async () => {
    await loadBillingOffer();
    setSelectedPlan("year");
    setPaywallOpen(true);
    await loadStorePrices();
  }, [loadBillingOffer, loadStorePrices]);

  /** Whether Plus is on now; the sheet closes when it is. */
  const refreshEntitlementAfterPurchase = useCallback(async () => {
    if (!session) {
      return false;
    }

    const profile = await fetchCurrentUser(session.accessToken);
    setUser(profile);
    if (profile.entitlement.live) {
      setPaywallOpen(false);
    }
    return profile.entitlement.live;
  }, [session]);

  const handleBuy = useCallback(
    async (productId: string) => {
      if (!session) {
        return;
      }

      await runPaywallAction("purchase", async () => {
        await purchasePaywallProduct(session.accessToken, productId);
        return refreshEntitlementAfterPurchase();
      });
    },
    [session, runPaywallAction, refreshEntitlementAfterPurchase],
  );

  const handleRestorePurchases = useCallback(async () => {
    if (!session) {
      return;
    }

    await runPaywallAction("restore", async () => {
      await restorePaywallPurchases(session.accessToken);
      return refreshEntitlementAfterPurchase();
    });
  }, [session, runPaywallAction, refreshEntitlementAfterPurchase]);

  const handleStartTrial = useCallback(async () => {
    if (!session) {
      return;
    }

    await runPaywallAction("trial", async () => {
      const result = await startTrialFromPaywall({
        startTrial: () => startNestTrial(session.accessToken),
        refreshProfile: () => fetchCurrentUser(session.accessToken),
      });
      if (result.status !== "started") {
        return false;
      }
      setUser(result.profile);
      setPaywallOpen(false);
      return true;
    });
  }, [session, runPaywallAction]);

  const accessState: PlusAccessState = user
    ? resolvePlusAccessState(user.entitlement, billingOffer)
    : "none-trial-used";

  const requestPremiumAccess = useCallback(async (): Promise<boolean> => {
    if (accessState === "live") {
      return true;
    }

    await openPaywall();
    return false;
  }, [accessState, openPaywall]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken: session?.accessToken ?? null,
      entitlement: user?.entitlement ?? null,
      isLoading,
      restoreFailed,
      retryRestore,
      signInSocial,
      signInWithCode,
      signOut,
      refreshUser,
      requestPremiumAccess,
      openPaywall,
      closePaywall,
      plus: {
        accessState,
        offer: billingOffer,
        monthPrice: paywallOffer?.monthPrice ?? null,
        priceLoading: isStorePriceLoading(paywallOffer, storeFailed),
        loadTerms,
        openPaywall,
      },
    }),
    [
      user,
      session,
      isLoading,
      restoreFailed,
      retryRestore,
      signInSocial,
      signInWithCode,
      signOut,
      refreshUser,
      requestPremiumAccess,
      openPaywall,
      closePaywall,
      accessState,
      billingOffer,
      paywallOffer,
      storeFailed,
      loadTerms,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <PaywallSheet
        visible={paywallOpen}
        view={buildPaywallSheetView({
          body: resolvePaywallBody(accessState, billingOffer, paywallOffer?.monthPrice ?? null),
          offer: paywallOffer,
          storeFailed,
          selected: selectedPlan,
          activity: paywallActivity,
          platform: Platform.OS,
        })}
        onDismiss={closePaywall}
        onSelectPlan={(plan) => {
          setSelectedPlan(plan);
          // A failure belongs to the plan it happened to.
          setPaywallActivity({ status: "idle" });
        }}
        onStartTrial={() => {
          void handleStartTrial();
        }}
        onBuy={(productId) => {
          void handleBuy(productId);
        }}
        onReloadStore={() => {
          setPaywallOffer(null);
          void loadStorePrices();
        }}
        onRestore={() => {
          void handleRestorePurchases();
        }}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
