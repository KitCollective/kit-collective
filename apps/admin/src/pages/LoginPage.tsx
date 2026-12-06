import type { IdentityLinkedProvider } from "@kit/api-contract";
import { type FormEvent, useRef, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.js";
import { resolveAuthErrorFeedback } from "../auth/auth-error-feedback.js";
import { AUTH_THROTTLE_BANNER_MESSAGE } from "../auth/identity-auth-error.js";
import { requestSocialIdToken, type SocialIdTokenRequester } from "../auth/social-id-token.js";
import { BrandLogo } from "../brand/BrandLogo.js";
import {
  CARD_MESSAGE_ID,
  type CardMessage,
  cardError,
  fieldErrorProps,
  useFocusOnMessage,
} from "../components/card-message.js";

const SESSION_ENDED: CardMessage = {
  text: "Your session has ended. Sign in again.",
  tone: "warning",
  field: null,
};

/** One message for a refused sign-in: the throttle, or the error about the given field. */
function refusal(error: unknown, fallback: string, field: string | null): CardMessage {
  const feedback = resolveAuthErrorFeedback(error, fallback);
  if (feedback.showThrottleBanner) {
    return { text: AUTH_THROTTLE_BANNER_MESSAGE, tone: "warning", field: null };
  }
  return cardError(feedback.error ?? fallback, field);
}

export function LoginPage({
  requestIdToken = requestSocialIdToken,
}: {
  /** Asks Google or Facebook for an id token; a test passes its own. */
  requestIdToken?: SocialIdTokenRequester;
}) {
  const { login, loginSocial, sessionExpired, user } = useAuth();
  const location = useLocation();
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<CardMessage | null>(null);
  const [submitting, setSubmitting] = useState<"password" | "social" | null>(null);
  const busy = submitting !== null;
  useFocusOnMessage(error, form);

  if (user?.role === "admin") {
    const redirectTo =
      typeof location.state === "object" &&
      location.state &&
      "from" in location.state &&
      typeof location.state.from === "string"
        ? location.state.from
        : // Admin's own landing place (ticket 41) is decided by the routes.
          "/";
    return <Navigate to={redirectTo} replace />;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) {
      setError(cardError("Enter your e-mail.", "email"));
      return;
    }
    if (!password) {
      setError(cardError("Enter your password.", "password"));
      return;
    }
    setSubmitting("password");
    setError(null);
    try {
      await login(email, password);
    } catch (submitError) {
      setError(refusal(submitError, "Invalid email or password", "email"));
    } finally {
      setSubmitting(null);
    }
  }

  async function onSocial(provider: IdentityLinkedProvider) {
    setSubmitting("social");
    setError(null);
    try {
      const idToken = await requestIdToken(provider);
      await loginSocial(provider, idToken);
    } catch (submitError) {
      setError(refusal(submitError, "Sign in failed", null));
    } finally {
      setSubmitting(null);
    }
  }

  // One message above the fields: what just went wrong wins over the session that had ended.
  const message = error ?? (sessionExpired ? SESSION_ENDED : null);

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={onSubmit} noValidate ref={form}>
        <BrandLogo variant="lockup" className="login-lockup" />
        <h1>Sign in to Admin</h1>
        {message ? (
          <div
            id={CARD_MESSAGE_ID}
            role="alert"
            className={message.tone === "warning" ? "banner-warning" : "banner-error"}
          >
            {message.text}
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="email">E-mail</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            {...fieldErrorProps(message, "email")}
          />
        </div>
        <div className="field">
          <div className="field-label-row">
            <label htmlFor="password">Password</label>
            <Link to="/reset" className="field-link">
              Forgot it?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            {...fieldErrorProps(message, "password")}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {submitting === "password" ? "Signing in…" : "Sign in"}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void onSocial("google")}
        >
          Continue with Google
        </button>
        <button
          type="button"
          className="btn btn-tertiary"
          disabled={busy}
          onClick={() => void onSocial("facebook")}
        >
          Continue with Facebook
        </button>
      </form>
    </div>
  );
}
