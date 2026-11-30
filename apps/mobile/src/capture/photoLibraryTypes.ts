/** What the app's own photo picker needs from the phone's library. */
export type LibraryPhoto = {
  /** Also the address a thumbnail is drawn from. */
  id: string;
};

export type LibraryAlbum = { id: string; title: string };

export type PhotoQuery = {
  /** Only photos taken at or after this time, in milliseconds. */
  since?: number;
  albumId?: string;
  /** Newest first unless set. */
  oldestFirst?: boolean;
  offset?: number;
  limit?: number;
};

export type PhotoLibrary = {
  /** True only for access to the whole library; "only some photos" counts as no. */
  requestFullAccess: () => Promise<boolean>;
  photos: (query: PhotoQuery) => Promise<LibraryPhoto[]>;
  albums: () => Promise<LibraryAlbum[]>;
  /** The photo as a file the app can read. */
  fileUri: (id: string) => Promise<string>;
};
