/** iOS's largest ordinary text size is 1.353; above it the accessibility sizes begin. */
const ordinaryTextCeiling = 1.4;

/** True when a row that holds two pieces of text should stack them instead. */
export function isLargeText(fontScale: number): boolean {
  return fontScale > ordinaryTextCeiling;
}
