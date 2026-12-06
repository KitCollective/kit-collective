import { identityVerifyRequestSchema, identityVerifyResponseSchema } from "@kit/api-contract";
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

export function VerifyPage() {
  const [params] = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const [token, setToken] = useState(params.get("token") ?? "");
  const [error, setError] = useState<CardMessage | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  useFocusOnMessage(error, form);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!token.trim()) {
      setError(cardError("Enter the code from the e-mail.", "token"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = identityVerifyRequestSchema.parse({ token });
      identityVerifyResponseSchema.parse(
        await apiFetch("/identity/verify", {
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
        <h1>Verify e-mail</h1>
        {error ? (
          <div id={CARD_MESSAGE_ID} role="alert" className="banner-error">
            {error.text}
          </div>
        ) : null}
        {done ? (
          <p className="login-card-note">E-mail verified. You can sign in.</p>
        ) : (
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
        )}
        {done ? (
          <Link to="/login" className="btn btn-primary">
            Sign in
          </Link>
        ) : (
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Verifying…" : "Verify"}
          </button>
        )}
      </form>
    </div>
  );
}
