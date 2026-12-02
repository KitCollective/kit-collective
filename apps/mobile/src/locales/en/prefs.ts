import type { Copy } from "../index";

export const prefs: Copy["prefs"] = {
  loadFailed: "Couldn't load settings",
  loginProviders: { email: "Email", google: "Google", facebook: "Facebook" },
  providerLinked: (name: string) => `${name} · Linked`,
  providerNotLinked: (name: string) => `${name} · Not linked`,
};
