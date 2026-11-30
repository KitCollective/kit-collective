/** How long ago a thread or a Bud happened, as short as the row has room for. */
export function formatThreadTime(iso: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) {
    return `${Math.max(1, minutes)} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} t`;
  }
  return `${Math.floor(hours / 24)} d`;
}
