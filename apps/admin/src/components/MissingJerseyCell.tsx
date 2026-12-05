/**
 * The jersey identity cell for a row with no jersey to show ("Jersey removed", "No jersey"): the
 * empty photo slot and the words, so the column keeps its shape (ticket 45).
 */
export function MissingJerseyCell({ label }: { label: string }) {
  return (
    <div className="identity-cell jersey-cell">
      <span className="jersey-thumb" aria-hidden="true" />
      <div>
        <div className="data-table-primary">{label}</div>
      </div>
    </div>
  );
}
