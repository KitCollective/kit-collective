import type { PhotoLibrary } from "./photoLibraryTypes";

/**
 * Android and web have no library to read: they use the system picker, which needs no photo
 * access. iOS has its own file, `photoLibrary.ios.ts`.
 */
export const photoLibrary: PhotoLibrary | null = null;
