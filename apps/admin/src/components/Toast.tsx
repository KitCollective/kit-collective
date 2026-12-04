import type { StaffAuditAction, StaffAuditTargetType } from "@kit/domain";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Link } from "react-router-dom";

/** The audit record a finished action wrote, as far as the page knows it. */
export type ToastAudit = {
  action: StaffAuditAction;
  targetType?: StaffAuditTargetType;
  targetId?: string | null;
};

export type ToastContent = {
  message: string;
  /** Links the toast to the audit log, filtered to this record; newest first, so it is on top. */
  audit?: ToastAudit;
};

const VISIBLE_MS = 5000;

/** The Audit log filtered to one action on one target. */
export function auditHref({ action, targetType, targetId }: ToastAudit): string {
  const query = new URLSearchParams({ audit_action: action });
  if (targetType) {
    query.set("audit_target", targetType);
  }
  if (targetId) {
    query.set("audit_target_id", targetId);
  }
  return `/audit?${query}`;
}

type ToastApi = { show: (content: ToastContent) => void };

const ToastContext = createContext<ToastApi | null>(null);

/**
 * The Admin 2.0 Toast (docs/design-system.md, Revision 2026-12-04; ticket 42): confirms a
 * finished action, one at a time, bottom centre, for five seconds, with a link to its audit record.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<(ToastContent & { key: number }) | null>(null);

  const show = useCallback((content: ToastContent) => {
    setShown((current) => ({ ...content, key: (current?.key ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!shown) {
      return;
    }
    const timer = setTimeout(() => setShown(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" aria-live="polite">
        {shown ? (
          <div key={shown.key} className="toast" role="status">
            <span>{shown.message}</span>
            {shown.audit ? (
              <Link to={auditHref(shown.audit)} className="toast-link">
                View in audit log
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

const NO_TOASTS: ToastApi = { show: () => undefined };

/** Shows a toast; outside the shell (a test of one page) it shows nothing. */
export function useToast(): ToastApi {
  return useContext(ToastContext) ?? NO_TOASTS;
}
