import type { IdentityLinkedProvider } from "@kit/api-contract";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import Toast from "react-native-toast-message";
import { requestSignInCode } from "@/api/identity";
import { useAuth } from "@/auth/AuthProvider";
import { resolveAuthErrorFeedback } from "@/auth/auth-error-feedback";
import { FirstSessionAnalysingScreen } from "@/first-session/analysing-screen";
import { FirstSessionChooserScreen } from "@/first-session/chooser-screen";
import {
  codeFailureFromError,
  isCompleteCode,
  RESEND_COUNTDOWN_SECONDS,
  sanitizeCode,
} from "@/first-session/code-entry";
import { CodeScreen, type CodeScreenStatus } from "@/first-session/code-screen";
import { cookieDeviceStore } from "@/first-session/cookie-device";
import { CookieSheet } from "@/first-session/cookie-sheet";
import { markCookiesAsked, shouldAskCookies } from "@/first-session/cookie-step";
import { exampleById } from "@/first-session/demo";
import { DemoScreen } from "@/first-session/demo-screen";
import { DoorSheet } from "@/first-session/door";
import { emailError as emailProblem, socialCancelledMessage } from "@/first-session/door-email";
import { JerseyDetailsScreen } from "@/first-session/jersey-details-screen";
import { LEGACY_DOOR_PARAM_VALUE } from "@/first-session/legacy-routes";
import {
  collectionHref,
  createFirstSession,
  firstSessionBackdrop,
  reduceFirstSession,
} from "@/first-session/session";
import { useResendCountdown } from "@/first-session/use-resend-countdown";
import { VisionFailedScreen } from "@/first-session/vision-failed-screen";
import { WelcomeScreen } from "@/first-session/welcome-screen";
import { copy } from "@/locales";
import { LoadingScreen } from "../_layout";

export default function FirstSessionHost() {
  const { user, isLoading, signInSocial, signInWithCode } = useAuth();
  // An old login, register or reset link lands here with ?door=1: Kom i gang opens at once.
  const { door } = useLocalSearchParams<{ door?: string }>();
  const [session, setSession] = useState(() => {
    const first = createFirstSession({ signedIn: false });
    return door === LEGACY_DOOR_PARAM_VALUE
      ? reduceFirstSession(first, { type: "openDoor" })
      : first;
  });
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [showThrottleBanner, setShowThrottleBanner] = useState(false);
  const [showSuspendedBanner, setShowSuspendedBanner] = useState(false);
  const [socialBusy, setSocialBusy] = useState<IdentityLinkedProvider | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [code, setCode] = useState("");
  const [codeStatus, setCodeStatus] = useState<CodeScreenStatus>("idle");
  const resendCountdown = useResendCountdown();
  // iOS cannot present the cookie sheet while the door's Modal is still leaving.
  const [doorLeaving, setDoorLeaving] = useState(false);
  // A sixth digit and a second tap must not send the same code twice.
  const codeInFlight = useRef(false);

  const dispatch = useCallback((event: Parameters<typeof reduceFirstSession>[1]) => {
    setSession((current) => reduceFirstSession(current, event));
  }, []);

  // The host is already mounted when an old login link arrives while the welcome screen is open.
  useEffect(() => {
    if (door === LEGACY_DOOR_PARAM_VALUE) {
      dispatch({ type: "openDoor" });
    }
  }, [door, dispatch]);

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (user && session.place === "welcome") {
    return <Redirect href="/(tabs)/collection" />;
  }

  if (session.place === "collection" || session.place === "tab-shell") {
    return <Redirect href={collectionHref(session)} />;
  }

  if (session.place === "jersey-details" && session.captureSessionId) {
    return (
      <JerseyDetailsScreen
        captureSessionId={session.captureSessionId}
        jerseysSavedInSession={session.jerseysSavedInSession}
        onJerseySavedInDump={() => {
          dispatch({ type: "recordDumpSave" });
        }}
        onSaved={() => {
          dispatch({ type: "saveJersey" });
        }}
      />
    );
  }

  function resetDoorFields() {
    setEmail("");
    setEmailError(null);
    setShowThrottleBanner(false);
    setCode("");
    setCodeStatus("idle");
    resendCountdown.clear();
  }

  function openDoor() {
    resetDoorFields();
    dispatch({ type: "openDoor" });
  }

  function closeDoor() {
    resetDoorFields();
    dispatch({ type: "closeDoor" });
  }

  function resetCodeEntry() {
    setCode("");
    setCodeStatus("idle");
    setShowThrottleBanner(false);
    setShowSuspendedBanner(false);
  }

  async function handleSubmitEmail() {
    // Return on the e-mail field is not blocked by the disabled button.
    if (socialBusy !== null || emailBusy) {
      return;
    }
    const problem = emailProblem(email);
    if (problem) {
      setEmailError(problem);
      return;
    }
    setEmailError(null);
    setShowThrottleBanner(false);
    setShowSuspendedBanner(false);
    setEmailBusy(true);
    try {
      await requestSignInCode(email.trim());
      resetCodeEntry();
      resendCountdown.start(RESEND_COUNTDOWN_SECONDS);
      dispatch({ type: "submitIdentity", method: "email" });
    } catch (caught) {
      const feedback = resolveAuthErrorFeedback(caught, copy.firstSession.code.requestFailed);
      setShowThrottleBanner(feedback.showThrottleBanner);
      setShowSuspendedBanner(feedback.showSuspendedBanner);
      setEmailError(feedback.fieldError);
    } finally {
      setEmailBusy(false);
    }
  }

  async function submitCode(value: string) {
    if (codeInFlight.current) {
      return;
    }
    codeInFlight.current = true;
    setCodeStatus("verifying");
    try {
      const askCookies = await shouldAskCookies(cookieDeviceStore);
      await signInWithCode(email.trim(), value);
      dispatch({ type: "submitIdentity", method: "code", askCookies });
    } catch (caught) {
      setCode("");
      const failure = codeFailureFromError(caught);
      if (failure === "wrong") {
        // Resend is available at once after a wrong code.
        resendCountdown.clear();
        setCodeStatus("wrong");
      } else if (failure === "suspended") {
        resendCountdown.clear();
        setShowSuspendedBanner(true);
        setCodeStatus("idle");
      } else if (failure === "expired" || failure === "throttled") {
        resendCountdown.clear();
        setShowThrottleBanner(failure === "throttled");
        setCodeStatus("expired");
      } else {
        setCodeStatus("idle");
        Toast.show({
          type: "error",
          position: "bottom",
          text1: copy.firstSession.code.verifyFailed,
        });
      }
    } finally {
      codeInFlight.current = false;
    }
  }

  function handleChangeCode(raw: string) {
    if (codeStatus === "verifying" || codeStatus === "expired") {
      return;
    }
    const next = sanitizeCode(raw);
    setCode(next);
    if (next.length > 0 && codeStatus === "wrong") {
      setCodeStatus("idle");
    }
    if (isCompleteCode(next)) {
      void submitCode(next);
    }
  }

  async function handleResend() {
    if (codeStatus === "verifying") {
      return;
    }
    try {
      await requestSignInCode(email.trim());
      resetCodeEntry();
      resendCountdown.start(RESEND_COUNTDOWN_SECONDS);
    } catch (caught) {
      const feedback = resolveAuthErrorFeedback(caught, copy.firstSession.code.requestFailed);
      if (feedback.showThrottleBanner) {
        setShowThrottleBanner(true);
      } else {
        Toast.show({
          type: "error",
          position: "bottom",
          text1: copy.firstSession.code.requestFailed,
        });
      }
    }
  }

  function handleWrongEmail() {
    resetCodeEntry();
    resendCountdown.clear();
    dispatch({ type: "backFromCode" });
  }

  async function handleSocial(provider: IdentityLinkedProvider) {
    setEmailError(null);
    setShowThrottleBanner(false);
    setShowSuspendedBanner(false);
    setSocialBusy(provider);
    try {
      const askCookies = await shouldAskCookies(cookieDeviceStore);
      await signInSocial(provider);
      setDoorLeaving(askCookies && Platform.OS === "ios");
      dispatch({ type: "submitIdentity", method: "social", askCookies });
    } catch (caught) {
      const feedback = resolveAuthErrorFeedback(caught, "");
      setShowThrottleBanner(feedback.showThrottleBanner);
      setShowSuspendedBanner(feedback.showSuspendedBanner);
      if (!feedback.showSuspendedBanner) {
        Toast.show({
          type: "error",
          position: "bottom",
          text1: socialCancelledMessage(provider),
        });
      }
    } finally {
      setSocialBusy(null);
    }
  }

  const backdrop = firstSessionBackdrop(session);

  return (
    <>
      {backdrop === "welcome" ? (
        <WelcomeScreen
          onStartDemo={(exampleId) => dispatch({ type: "startDemo", exampleId })}
          onStart={() => dispatch({ type: "startAdd" })}
          onHaveAccount={() => openDoor()}
        />
      ) : null}
      {backdrop === "demo" && session.demoExampleId ? (
        <DemoScreen
          example={exampleById(session.demoExampleId)}
          onStart={() => openDoor()}
          onTryAnother={() => {
            dispatch({ type: "demoTryAnother" });
          }}
        />
      ) : null}
      {backdrop === "vision-failed" ? (
        <VisionFailedScreen
          captureSessionId={session.captureSessionId}
          onFillSelf={() => dispatch({ type: "fillSelf" })}
          onTryAnother={() => dispatch({ type: "tryAnotherPhoto" })}
        />
      ) : null}
      {session.place === "chooser" ? (
        <FirstSessionChooserScreen
          onClose={() => dispatch({ type: "cancelChooser" })}
          onPhotosPicked={(sessionId) => dispatch({ type: "photosPicked", sessionId })}
        />
      ) : null}
      {backdrop === "analysing" && session.captureSessionId ? (
        <FirstSessionAnalysingScreen
          captureSessionId={session.captureSessionId}
          onVisionComplete={() => dispatch({ type: "visionComplete" })}
          onVisionFailed={() => dispatch({ type: "visionFailed" })}
          onFillSelf={() => dispatch({ type: "fillSelf" })}
        />
      ) : null}
      {session.place === "code" ? (
        <CodeScreen
          email={email.trim()}
          code={code}
          status={codeStatus}
          resendSeconds={resendCountdown.seconds}
          showThrottleBanner={showThrottleBanner}
          showSuspendedBanner={showSuspendedBanner}
          onChangeCode={handleChangeCode}
          onResend={() => {
            void handleResend();
          }}
          onWrongEmail={handleWrongEmail}
          onBack={handleWrongEmail}
        />
      ) : null}
      {session.place === "cookies" ? (
        <CookieSheet
          visible={!doorLeaving}
          onAnswered={() => {
            void markCookiesAsked(cookieDeviceStore);
            dispatch({ type: "cookiesDone" });
          }}
          onDismiss={() => dispatch({ type: "cookiesDone" })}
        />
      ) : null}
      <DoorSheet
        visible={session.place === "door"}
        email={email}
        emailError={emailError}
        showThrottleBanner={showThrottleBanner}
        showSuspendedBanner={showSuspendedBanner}
        socialBusy={socialBusy}
        emailBusy={emailBusy}
        onClose={closeDoor}
        onModalHide={() => setDoorLeaving(false)}
        onEmailChange={(value) => {
          setEmail(value);
          setEmailError(null);
        }}
        onSubmit={() => {
          void handleSubmitEmail();
        }}
        onSocial={(provider) => {
          void handleSocial(provider);
        }}
      />
    </>
  );
}
