import type { Copy } from "../index";

export const auth: Copy["auth"] = {
  throttleBanner: "Too many attempts. Wait a moment and try again.",
  social: {
    notConfigured: "Social login isn't set up",
    failed: "Couldn't log in",
  },
  restoreFailed: {
    message: "Couldn't connect. Try again.",
    retry: "Try again",
  },
};
