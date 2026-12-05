import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthProvider.js";
import { AuthenticatedImage } from "./AuthenticatedImage.js";

/**
 * The jersey identity cell (docs/design-system.md, Revision 2026-12-04, Cell types): a 36 × 48
 * photo, then the club over `season · type` in mono. Without a photo the slot stays empty.
 */
export function JerseyCell({
  photoPath,
  title,
  meta,
}: {
  photoPath: string | null;
  title: ReactNode;
  /** `season · type`; left out for a jersey that is gone. */
  meta?: ReactNode;
}) {
  const { token } = useAuth();
  return (
    <div className="identity-cell">
      <span className="jersey-photo" aria-hidden="true">
        {photoPath && token ? <AuthenticatedImage path={photoPath} token={token} /> : null}
      </span>
      <div>
        <div className="data-table-primary">{title}</div>
        {meta ? <div className="data-table-meta data-table-mono">{meta}</div> : null}
      </div>
    </div>
  );
}
