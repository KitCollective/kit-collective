/** iOS's largest ordinary text size is 1.353; above it the accessibility sizes begin. */
const ordinaryTextCeiling = 1.4;

/** True when a row that holds two pieces of text should stack them instead. */
export function isLargeText(fontScale: number): boolean {
  return fontScale > ordinaryTextCeiling;
}

/** Two columns of tiles, one from the first accessibility size: half a screen holds one word. */
export function gridColumns(fontScale: number): 1 | 2 {
  return isLargeText(fontScale) ? 1 : 2;
}

/** `items` in rows of `columns`; the last row may be short. */
export function inRows<T>(items: readonly T[], columns: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += columns) {
    rows.push(items.slice(index, index + columns));
  }
  return rows;
}
