/**
 * The confirm page behind the link in the confirmation mail. The token sits in the URL fragment and
 * leaves the browser only in the body of `POST /v1/newsletter/confirm`, on a button press: opening
 * the page makes no request, so a mail scanner that follows the link confirms nothing.
 */
import { failureMessages } from "./waitlist-messages";

type Outcome = "confirmed" | "expired" | "busy" | "failed";

const readToken = () => window.location.hash.slice(1);

async function confirm(endpoint: string, token: string): Promise<Outcome> {
  if (!endpoint) return "failed";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
      referrerPolicy: "no-referrer",
    });
    // A token the API will not even read (cut off by a mail client) is a link that does not work.
    if (response.status === 400) return "expired";
    if (response.status === 429) return "busy";
    if (!response.ok) return "failed";
    const body: unknown = await response.json();
    const status = typeof body === "object" && body && "status" in body ? body.status : undefined;
    return status === "confirmed" || status === "expired" ? status : "failed";
  } catch {
    return "failed";
  }
}

const page = document.querySelector<HTMLElement>("[data-confirm]");
const text = page?.querySelector<HTMLElement>("[data-confirm-text]");
const button = page?.querySelector<HTMLButtonElement>("[data-confirm-button]");
const home = page?.querySelector<HTMLAnchorElement>("[data-confirm-home]");
const error = page?.querySelector<HTMLElement>("[data-confirm-error]");

if (page && text && button && home && error) {
  const show = (state: "confirmed" | "expired") => {
    text.textContent = page.dataset[state] ?? "";
    button.hidden = true;
    error.textContent = "";
    home.hidden = state !== "expired";
  };

  let sending = false;
  button.addEventListener("click", async () => {
    if (sending) return;
    sending = true;
    // `aria-disabled` rather than `disabled`, so keyboard focus stays on the button.
    button.setAttribute("aria-disabled", "true");
    error.textContent = "";

    const token = readToken();
    const outcome = token ? await confirm(page.dataset.endpoint ?? "", token) : "expired";

    sending = false;
    button.removeAttribute("aria-disabled");
    if (outcome === "busy" || outcome === "failed") {
      error.textContent = failureMessages[outcome];
      return;
    }
    show(outcome);
    // The button is gone: put focus on what replaced it.
    (outcome === "expired" ? home : text).focus();
  });

  if (readToken()) button.disabled = false;
  else show("expired");
}
