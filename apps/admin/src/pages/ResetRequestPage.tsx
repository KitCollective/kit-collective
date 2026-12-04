import {
  identityPasswordResetAcceptedSchema,
  identityPasswordResetRequestSchema,
} from "@kit/api-contract";
import { type FormEvent, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api/client.js";
import { BrandLogo } from "../brand/BrandLogo.js";
import {
  CARD_MESSAGE_ID,
  type CardMessage,
  cardError,
  fieldErrorProps,
  useFocusOnMessage,
} from "../components/card-message.js";

/** The same sentence whether or not the address has an account (CONTEXT.md, Password reset). */
const RESET_ANSWER = "If an account exists for that e-mail, a reset link is on its way.";

export function ResetRequestPage() {
  const form = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<CardMessage | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  useFocusOnMessage(error, form);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) {
      setError(cardError("Enter your e-mail.", "email"));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = identityPasswordResetRequestSchema.parse({ email });
      identityPasswordResetAcceptedSchema.parse(
        await apiFetch("/identity/password-reset", {
          method: "POST",
          body: JSON.stringify(payload),
        }),
      );
      setDone(true);
    } catch {
      setError(cardError("Could not send a reset link.", "email"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={onSubmit} noValidate ref={form}>
        <BrandLogo variant="lockup" className="login-lockup" />
        <h1>Reset password</h1>
        {error ? (
          <div id={CARD_MESSAGE_ID} role="alert" className="banner-error">
            {error.text}
          </div>
        ) : null}
        {done ? (
          <p className="login-card-note">{RESET_ANSWER}</p>
        ) : (
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              {...fieldErrorProps(error, "email")}
            />
          </div>
        )}
        {done ? (
          <Link to="/reset/complete" className="btn btn-primary">
            I have a code
          </Link>
        ) : (
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Sending…" : "Send link"}
          </button>
        )}
        <p className="login-card-note">
          <Link to="/login">Back to sign in</Link>
        </p>
      </form>
    </div>
  );
}
