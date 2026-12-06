import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "./AuthenticatedImage.js";

const plain = (text: string): ReactNode => text;

/**
 * Identity, person (docs/design-system.md, Admin 2.0 · 5): a round avatar of initials (Staff in
 * ink), handle over e-mail. `mark` highlights the table's search.
 */
export function PersonCell({
  handle,
  email,
  staff,
  monogram,
  mark = plain,
}: {
  handle: string;
  email: string;
  staff: boolean;
  /** The initials when the handle has none. */
  monogram?: string;
  mark?: (text: string) => ReactNode;
}) {
  return (
    <div className="identity-cell">
      <span
        className={staff ? "avatar-initials avatar-initials--staff" : "avatar-initials"}
        aria-hidden="true"
      >
        {handle.slice(0, 2).toUpperCase() || monogram}
      </span>
      <div>
        <div className="data-table-primary">{mark(handle)}</div>
        <div className="data-table-meta">{mark(email)}</div>
      </div>
    </div>
  );
}

/**
 * Identity, jersey (Admin 2.0 · 5): the Collector's photo at 36 × 48 (3:4), club over
 * `season · type` in mono. An empty slot when there is no photo; a side with no name is a dash.
 */
export function JerseyCell({
  clubLabel,
  seasonLabel,
  type,
  photoPath,
  mark = plain,
}: {
  clubLabel: string;
  seasonLabel: string;
  type: string;
  photoPath?: string;
  mark?: (text: string) => ReactNode;
}) {
  const { token } = useAuth();
  return (
    <div className="identity-cell jersey-cell">
      <span className="jersey-thumb" aria-hidden="true">
        {photoPath && token ? <AuthenticatedImage path={photoPath} token={token} /> : null}
      </span>
      <div>
        <div className="data-table-primary">{clubLabel ? mark(clubLabel) : "—"}</div>
        <div className="data-table-meta data-table-mono">
          {mark(seasonLabel)} · {type}
        </div>
      </div>
    </div>
  );
}
