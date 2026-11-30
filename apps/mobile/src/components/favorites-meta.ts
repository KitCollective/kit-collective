import { copy } from "@/locales";

export function favoritesMetaLine(count: number): string {
  return copy.collection.favoritesMeta(count);
}
