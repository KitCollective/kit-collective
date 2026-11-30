import {
  Album,
  Asset,
  AssetField,
  MediaType,
  Query,
  requestPermissionsAsync,
} from "expo-media-library";
import type { PhotoLibrary } from "./photoLibraryTypes";

export const photoLibrary: PhotoLibrary | null = {
  requestFullAccess: async () => {
    const answer = await requestPermissionsAsync(false);
    return answer.granted && answer.accessPrivileges !== "limited";
  },
  photos: async ({ since, albumId, oldestFirst = false, offset, limit }) => {
    let query = new Query().eq(AssetField.MEDIA_TYPE, MediaType.IMAGE);
    if (since !== undefined) {
      query = query.gte(AssetField.CREATION_TIME, since);
    }
    if (albumId !== undefined) {
      query = query.album(new Album(albumId));
    }
    query = query.orderBy({ key: AssetField.CREATION_TIME, ascending: oldestFirst });
    if (limit !== undefined) {
      query = query.limit(limit);
    }
    if (offset !== undefined) {
      query = query.offset(offset);
    }
    const assets = await query.exe();
    return assets.map((asset) => ({ id: asset.id }));
  },
  albums: async () => {
    const albums = await Album.getAll();
    return Promise.all(
      albums.map(async (album) => ({ id: album.id, title: await album.getTitle() })),
    );
  },
  fileUri: (id) => new Asset(id).getUri(),
};
