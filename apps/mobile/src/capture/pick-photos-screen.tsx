import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList } from "react-native";
import { captureScrollStyle, pickGridStyle } from "@/capture/capture-style";
import { expoPhotoManipulatorAdapter } from "@/capture/expoPhotoManipulatorAdapter";
import {
  exportPickedPhotos,
  loadOpening,
  type PickerTab,
  pickButtonLabel,
  pickedAfterLeavingToday,
  toggleAllPicked,
  togglePicked,
} from "@/capture/ownPicker";
import { galleryMultiSelectQuality } from "@/capture/photoBytes";
import type { LibraryAlbum, LibraryPhoto, PhotoLibrary } from "@/capture/photoLibraryTypes";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import {
  Banner,
  Button,
  IconButton,
  Inline,
  Inset,
  ListRow,
  PickCell,
  Screen,
  Stack,
  Text,
  TextTabs,
} from "@/ui";

const COLUMNS = 4;
const PAGE = 120;

type PickPhotosScreenProps = {
  library: PhotoLibrary;
  /** The chosen photos as app files, in the order they were chosen. */
  onPicked: (uris: string[]) => void;
  onCamera: () => void;
  onClose: () => void;
};

async function toJpeg(uri: string): Promise<string> {
  const jpeg = await expoPhotoManipulatorAdapter.manipulateAsync(uri, [], {
    compress: galleryMultiSelectQuality(),
    format: "jpeg",
    includeBase64: false,
  });
  return jpeg.uri;
}

/** Board Bulk 1 · Vælg fotos: everything from today is chosen already. */
export function PickPhotosScreen({ library, onPicked, onCamera, onClose }: PickPhotosScreenProps) {
  const theme = useKitTheme();
  const grid = pickGridStyle(theme);
  const scroll = captureScrollStyle(theme);
  const tabs = [
    { value: "today", label: copy.capture.pick.tabToday, testID: "pick-tab-today" },
    { value: "recent", label: copy.capture.pick.tabRecent, testID: "pick-tab-recent" },
    { value: "albums", label: copy.capture.pick.tabAlbums, testID: "pick-tab-albums" },
  ] as const;
  const [tab, setTab] = useState<PickerTab>("today");
  const [today, setToday] = useState<LibraryPhoto[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [recent, setRecent] = useState<LibraryPhoto[]>([]);
  const [albums, setAlbums] = useState<LibraryAlbum[] | null>(null);
  const [album, setAlbum] = useState<LibraryAlbum | null>(null);
  const [albumPhotos, setAlbumPhotos] = useState<LibraryPhoto[]>([]);
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(0);
  /** False until the Collector chooses or unchooses a photo themself. */
  const touched = useRef(false);
  const loadingRecent = useRef(false);
  const recentEnded = useRef(false);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    loadOpening(library, Date.now())
      .then((opening) => {
        setToday(opening.today);
        setPicked(opening.picked);
        setTab(opening.tab);
      })
      .catch(() => {
        setToday([]);
        setTab("recent");
      });
  }, [library]);

  const loadRecent = useCallback(
    (offset: number) => {
      if (loadingRecent.current || recentEnded.current) {
        return;
      }
      loadingRecent.current = true;
      library
        .photos({ offset, limit: PAGE })
        .then((page) => {
          recentEnded.current = page.length < PAGE;
          setRecent((current) => [...current.slice(0, offset), ...page]);
        })
        .catch(() => undefined)
        .finally(() => {
          loadingRecent.current = false;
        });
    },
    [library],
  );

  useEffect(() => {
    if (tab === "recent" && recent.length === 0) {
      loadRecent(0);
    }
    if (tab === "albums") {
      library
        .albums()
        .then(setAlbums)
        .catch(() => setAlbums([]));
    }
  }, [tab, recent.length, library, loadRecent]);

  const openAlbum = (next: LibraryAlbum) => {
    setAlbum(next);
    setAlbumPhotos([]);
    library
      .photos({ albumId: next.id })
      .then(setAlbumPhotos)
      .catch(() => undefined);
  };

  const confirm = async () => {
    setExporting(true);
    setFailed(0);
    const result = await exportPickedPhotos(picked, { fileUri: library.fileUri, toJpeg });
    if (!mounted.current) {
      return;
    }
    if (result.failed.length > 0) {
      setPicked((current) => current.filter((id) => !result.failed.includes(id)));
      setFailed(result.failed.length);
      setExporting(false);
      return;
    }
    onPicked(result.uris);
  };

  const showAlbumList = tab === "albums" && album === null;
  const photos = tab === "today" ? (today ?? []) : tab === "recent" ? recent : albumPhotos;

  return (
    <Screen testID="capture-pick" safeBottom>
      <Inline justify="between">
        <IconButton
          variant="soft"
          icon="close"
          label={copy.capture.common.close}
          testID="pick-close"
          onPress={onClose}
        />
        <Button
          size="compact"
          icon="camera-outline"
          label={copy.capture.pick.camera}
          testID="pick-camera"
          onPress={onCamera}
        />
      </Inline>
      <Inset x="lg">
        <Stack gap="sm">
          <Text variant="screenTitle" accessibilityRole="header">
            {copy.capture.pick.title}
          </Text>
          <Text variant="body" color="contentSecondary">
            {copy.capture.pick.body}
          </Text>
        </Stack>
      </Inset>
      <TextTabs
        tabs={tabs}
        value={tab}
        onChange={(next) => {
          if (tab === "today" && next !== "today") {
            setPicked((current) => pickedAfterLeavingToday(current, { touched: touched.current }));
            touched.current = true;
          }
          setTab(next);
          setAlbum(null);
        }}
      />
      {tab === "albums" && album !== null ? (
        <ListRow
          title={copy.capture.pick.allAlbums}
          variant="value"
          value={album.title}
          onPress={() => setAlbum(null)}
        />
      ) : null}
      {!showAlbumList && tab !== "recent" && photos.length > 0 ? (
        <Inline justify="end">
          <Button
            size="compact"
            icon="checkmark-circle-outline"
            testID="pick-all"
            label={
              photos.every((photo) => picked.includes(photo.id))
                ? copy.capture.pick.unpickAll
                : copy.capture.pick.pickAll
            }
            onPress={() => {
              touched.current = true;
              setPicked((current) =>
                toggleAllPicked(
                  current,
                  photos.map((photo) => photo.id),
                ),
              );
            }}
          />
        </Inline>
      ) : null}
      {showAlbumList ? (
        <FlatList
          key="albums"
          style={scroll.fill}
          data={albums ?? []}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            albums !== null ? (
              <Inset all="lg">
                <Text variant="body" color="contentSecondary">
                  {copy.capture.pick.noAlbums}
                </Text>
              </Inset>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <ListRow
              title={item.title}
              variant="link"
              testID={`pick-album-${index}`}
              onPress={() => openAlbum(item)}
            />
          )}
        />
      ) : (
        <FlatList
          key="photos"
          style={scroll.fill}
          data={photos}
          numColumns={COLUMNS}
          columnWrapperStyle={grid.row}
          contentContainerStyle={grid.content}
          keyExtractor={(item) => item.id}
          extraData={picked}
          onEndReached={tab === "recent" ? () => loadRecent(recent.length) : undefined}
          ListEmptyComponent={
            tab === "today" && today !== null ? (
              <Inset all="lg">
                <Text variant="body" color="contentSecondary">
                  {copy.capture.pick.noPhotosToday}
                </Text>
              </Inset>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <PickCell
              testID={`pick-photo-${index}`}
              uri={item.id}
              label={copy.capture.pick.photoLabel(index + 1, photos.length)}
              picked={picked.includes(item.id)}
              onPress={() => {
                touched.current = true;
                setPicked((current) => togglePicked(current, item.id));
              }}
            />
          )}
        />
      )}
      {failed > 0 ? (
        <Banner variant="error" title={copy.capture.pick.failed(failed)} testID="pick-failed" />
      ) : null}
      <Inset x="lg">
        <Button
          label={pickButtonLabel(picked.length)}
          testID="pick-confirm"
          disabled={picked.length === 0}
          loading={exporting}
          onPress={() => void confirm()}
        />
      </Inset>
    </Screen>
  );
}
