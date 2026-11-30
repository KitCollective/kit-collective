/**
 * Waitlist forms. Sends `{ email, source }` as JSON to the form's endpoint and shows the result
 * in the form's status line. Every form on the page turns to "done" after one sign-up.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const messages = {
  invalid: "Skriv en gyldig e-mail.",
  sending: "Skriver dig op …",
  done: "Du er på listen. Vi skriver, når appen er klar.",
  closed: "Ventelisten åbner om lidt. Prøv igen senere.",
  busy: "Der kom mange tilmeldinger på én gang. Prøv igen om et kvarter.",
  failed: "Det gik ikke. Prøv igen om lidt.",
};

type Outcome = "done" | "closed" | "invalid" | "busy" | "failed";

/** What `POST /v1/waitlist` receives (`waitlistSignupRequestSchema` in @kit/api-contract). */
type WaitlistSignup = { email: string; source: string };

async function submit(endpoint: string, dev: boolean, body: WaitlistSignup): Promise<Outcome> {
  if (!endpoint) return dev ? "done" : "closed";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return "done";
    if (response.status === 400) return "invalid";
    if (response.status === 429) return "busy";
    return "failed";
  } catch {
    return "failed";
  }
}

function setStatus(status: HTMLElement | null, text: string, state: "" | "is-done" | "is-error") {
  if (!status) return;
  status.textContent = text;
  status.classList.remove("is-done", "is-error");
  if (state) status.classList.add(state);
}

const forms = Array.from(document.querySelectorAll<HTMLFormElement>("[data-waitlist]"));

function markAllDone() {
  for (const form of forms) {
    form.classList.add("is-done");
    for (const control of Array.from(form.querySelectorAll("input, button"))) {
      control.setAttribute("disabled", "");
    }
    setStatus(form.querySelector("[data-waitlist-status]"), messages.done, "is-done");
  }
}

for (const form of forms) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = form.querySelector<HTMLElement>("[data-waitlist-status]");
    const input = form.querySelector<HTMLInputElement>("input[name=email]");
    const button = form.querySelector<HTMLButtonElement>("button");
    const email = input?.value.trim() ?? "";

    if (!EMAIL.test(email)) {
      setStatus(status, messages.invalid, "is-error");
      input?.focus();
      return;
    }

    setStatus(status, messages.sending, "");
    if (button) button.disabled = true;
    const outcome = await submit(form.dataset.endpoint ?? "", form.dataset.dev === "true", {
      email,
      source: form.dataset.source ?? "",
    });
    if (button) button.disabled = false;

    if (outcome === "done") {
      markAllDone();
      return;
    }
    setStatus(status, messages[outcome], "is-error");
  });
}
