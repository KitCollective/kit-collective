import { Fragment, type ReactNode, useSyncExternalStore } from "react";
import { getLocale, subscribeLocale } from "./index";

/**
 * Re-renders everything below it when the language changes, so a screen that holds on to its
 * last render (memo, a list row) still reads the new text. State below it is rebuilt; the
 * route stays, because it lives in the navigation container above.
 */
export function LocaleBoundary({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale);
  return <Fragment key={locale}>{children}</Fragment>;
}
