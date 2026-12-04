import type { Copy } from "../index";

export const auth: Copy["auth"] = {
  throttleBanner: "Too many attempts. Wait a moment and try again.",
  social: {
    notConfigured: "Social login isn't set up",
    failed: "Couldn't log in",
  },
  suspended: {
    title: "Your account is suspended",
    message: (supportEmail: string | null): string =>
      supportEmail
        ? `You can't log in right now. Write to ${supportEmail} if you have questions.`
        : "You can't log in right now. Contact KitCollective if you have questions.",
  },
  restoreFailed: {
    message: "Couldn't connect. Try again.",
    retry: "Try again",
  },
};
