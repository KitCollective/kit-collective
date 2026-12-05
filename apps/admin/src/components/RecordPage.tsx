import type { ReactNode } from "react";
import { BackLink } from "./BackLink.js";

export type RecordDetail = {
  label: string;
  /** Shown as a dash when there is none. */
  value: ReactNode;
};

type RecordPageProps = {
  /** The list the back link returns to. */
  back: string;
  /** What the page is about while it loads. */
  noun: string;
  /** The record's name; null until it has loaded. */
  title: string | null;
  /** The record's mark or avatar, beside the name. */
  mark?: ReactNode;
  /** A line under the name, such as a Collector's e-mail. */
  subtitle?: ReactNode;
  /** Its state, as pills under the name. */
  state?: ReactNode;
  actions?: ReactNode;
  /** Label-over-value details in the right rail. */
  details?: readonly RecordDetail[];
  /** More of the rail under the details, such as a Collector's data requests. */
  rail?: ReactNode;
  error?: string | null;
  loading?: boolean;
  children?: ReactNode;
};

/**
 * The Admin 2.0 record page (docs/design-system.md, Revision 2026-12-04): a header with the
 * identity, state and actions on the right, a main column, and a right rail of label-over-value
 * details. Sections are divided by hairlines, not boxed.
 */
export function RecordPage({
  back,
  noun,
  title,
  mark,
  subtitle,
  state,
  actions,
  details,
  rail,
  error,
  loading,
  children,
}: RecordPageProps) {
  return (
    <div className="drill-page record-page">
      <header className="record-header">
        <div className="record-header-identity">
          <div className="record-header-title">
            <BackLink to={back} />
            {mark}
            <div>
              <h2>{title ?? noun}</h2>
              {subtitle && title !== null ? (
                <p className="record-header-subtitle">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {state ? <div className="record-header-state">{state}</div> : null}
        </div>
        {actions ? <div className="record-header-actions">{actions}</div> : null}
      </header>

      {error ? <div className="banner-error">{error}</div> : null}
      {loading ? <p className="type-body">Loading {noun.toLowerCase()}…</p> : null}

      <div className="record-body">
        <div className="record-main">{children}</div>
        {details && details.length > 0 && title !== null ? (
          <aside className="record-rail" aria-label="Details">
            <dl>
              {details.map((detail) => (
                <div key={detail.label}>
                  <dt>{detail.label}</dt>
                  <dd>{detail.value ?? "—"}</dd>
                </div>
              ))}
            </dl>
            {rail}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
