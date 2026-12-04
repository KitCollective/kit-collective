import {
  identityPasswordResetAcceptedSchema,
  identityPasswordResetCompleteSchema,
} from "@kit/api-contract";
import { type FormEvent, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { BrandLogo } from "../brand/BrandLogo.js";
import {
  CARD_MESSAGE_ID,
  type CardMessage,
  cardError,
  fieldErrorProps,
  useFocusOnMessage,
} from "../components/card-message.js";

const MIN_PASSWORD_LENGTH = 8;

/** The first field that is not ready, in the order the card shows them. */
function missing(token: string, password: string): CardMessage | null {
  if (!token.trim()) {
    return cardError("Enter the code from the e-mail.", "token");
  }
  if (!password) {
    return cardError("Enter a new password.", "password");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return cardError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`, "password");
  }
  return null;
}

export function ResetCompletePage() {
  const [params] = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const [token, setToken] = useState(params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<CardMessage | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  useFocusOnMessage(error, form);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const notReady = missing(token, password);
    if (notReady) {
      setError(notReady);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = identityPasswordResetCompleteSchema.parse({ token, password });
      identityPasswordResetAcceptedSchema.parse(
        await apiFetch("/identity/password-reset/complete", {
          method: "POST",
          body: JSON.stringify(payload),
        }),
      );
      setDone(true);
    } catch {
      setError(cardError("This link is invalid or expired.", "token"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={onSubmit} noValidate ref={form}>
        <BrandLogo variant="lockup" className="login-lockup" />
        <h1>New password</h1>
        {error ? (
          <div id={CARD_MESSAGE_ID} role="alert" className="banner-error">
            {error.text}
          </div>
        ) : null}
        {done ? (
          <p className="login-card-note">Password updated. Other sessions were revoked.</p>
        ) : (
          <>
            <div className="field">
              <label htmlFor="token">Code</label>
              <input
                id="token"
                autoComplete="one-time-code"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                {...fieldErrorProps(error, "token")}
              />
            </div>
            <div className="field">
              <label htmlFor="password">New password</label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                {...fieldErrorProps(error, "password")}
              />
            </div>
          </>
        )}
        {done ? (
          <Link to="/login" className="btn btn-primary">
            Sign in
          </Link>
        ) : (
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Saving…" : "Save password"}
          </button>
        )}
      </form>
    </div>
  );
}
