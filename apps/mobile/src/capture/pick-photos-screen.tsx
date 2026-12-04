import type { JerseyCondition } from "@kit/domain";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureScrollStyle, pickFooterStyle, pickGridStyle } from "@/capture/capture-style";
import { expoPhotoManipulatorAdapter } from "@/capture/expoPhotoManipulatorAdapter";
import {
  exportPickedPhotos,
  loadOpening,
  type PickerTab,
  pickButtonLabel,
  pickedAfterLeavingToday,
  sortsPicked,
  toggleAllPicked,
  togglePicked,
} from "@/capture/ownPicker";
import { galleryMultiSelectQuality } from "@/capture/photoBytes";
import type { LibraryAlbum, LibraryPhoto, PhotoLibrary } from "@/capture/photoLibraryTypes";
import { PrepareScreen } from "@/capture/prepare-screen";
import { handOffPrepare } from "@/capture/prepareHandoff";
import {
  type PrepareProgress,
  photoReady,
  prepareView,
  startPrepare,
} from "@/capture/preparePhotos";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { SwipeLockedScrollView } from "@/navigation/place-swipe-lock";
import {
  Banner,
  Button,
  Icon,
  Inline,
  Inset,
  ListRow,
  PickCell,
  PresentedHeader,
  Pressable,
  Screen,
  Text,
  TextTabs,
} from "@/ui";
import { useLargeText } from "@/ui/use-large-text";

const COLUMNS = 4;
/** The sideways tab row keeps its content's height in the screen's column. */
const tabRowStyle = { flexGrow: 0 };
const PAGE = 120;

type PickPhotosScreenProps = {
  library: PhotoLibrary;
  /** The chosen photos as app files, in the order they were chosen. */
  onPicked: (uris: string[]) => void;
  onCamera: () => void;
  onClose: () => void;
  /** Vision will sort what is picked: "Sortér" then opens "Gør fotos klar" (board Bulk 1½). */
  sortsWithVision: boolean;
  /**
   * The add flow's one stage takes over at "Sortér": the picked photos (by their library ids, which
   * also draw them) and how far their copying has come. Null when the copying failed and the
   * picker is back. Without it the picker shows "Gør fotos klar" itself.
   */
  onPreparing?: (preparing: PickedPreparing | null) => void;
};

export type PickedPreparing = { ids: string[]; progress: PrepareProgress };

async function toJpeg(uri: string): Promise<string> {
  const jpeg = await expoPhotoManipulatorAdapter.manipulateAsync(uri, [], {
    compress: galleryMultiSelectQuality(),
    format: "jpeg",
    includeBase64: false,
  });
  return jpeg.uri;
}

/** Board Bulk 1 · Vælg fotos: everything from today is chosen already. */
export function PickPhotosScreen({
  library,
  onPicked,
  onCamera,
  onClose,
  sortsWithVision,
  onPreparing,
}: PickPhotosScreenProps) {
  const theme = useKitTheme();
  const grid = pickGridStyle(theme);
  const scroll = captureScrollStyle(theme);
  const footer = pickFooterStyle(theme, useSafeAreaInsets().bottom);
  const { largeText } = useLargeText();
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
  /** "Gør fotos klar" while the photos are copied, with the condition asked meanwhile. */
  const [prepare, setPrepare] = useState<PrepareProgress | null>(null);
  const [condition, setCondition] = useState<JerseyCondition | null>(null);
  const [questionClosed, setQuestionClosed] = useState(false);
  const answer = useRef({ condition, questionClosed });
  answer.current = { condition, questionClosed };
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
    const preparing = sortsWithVision && sortsPicked(picked.length);
    setExporting(true);
    setFailed(0);
    let progress = startPrepare(picked.length, { withExport: true });
    const ids = picked;
    const show = (next: PrepareProgress | null) => {
      if (onPreparing) {
        onPreparing(next ? { ids, progress: next } : null);
      } else {
        setPrepare(next);
      }
    };
    show(preparing ? progress : null);
    const result = await exportPickedPhotos(picked, {
      fileUri: library.fileUri,
      toJpeg,
      onExported: (uri) => {
        progress = photoReady(progress, "exported", uri);
        if (preparing && mounted.current) {
          show(progress);
        }
      },
    });
    if (!mounted.current) {
      return;
    }
    if (result.failed.length > 0) {
      setPicked((current) => current.filter((id) => !result.failed.includes(id)));
      setFailed(result.failed.length);
      setExporting(false);
      show(null);
      return;
    }
    // A run that is not sorted by Vision leaves nothing for the overview to go on with.
    handOffPrepare(preparing ? { sessionId: null, progress, ...answer.current } : null);
    onPicked(result.uris);
  };

  if (prepare) {
    return (
      <PrepareScreen
        view={prepareView(prepare)}
        condition={condition}
        questionClosed={questionClosed}
        onCondition={setCondition}
        onCloseQuestion={() => setQuestionClosed(true)}
        onClose={onClose}
      />
    );
  }

  const showAlbumList = tab === "albums" && album === null;
  const sourceTabs = (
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
  );
  const photos = tab === "today" ? (today ?? []) : tab === "recent" ? recent : albumPhotos;

  return (
    <Screen testID="capture-pick">
      <PresentedHeader
        title={copy.capture.pick.title}
        onClose={onClose}
        closeLabel={copy.capture.common.close}
        closeTestID="pick-close"
        iconAction={{
          icon: "camera-outline",
          label: copy.capture.pick.camera,
          testID: "pick-camera",
          onPress: onCamera,
        }}
      />
      {largeText ? (
        // At large text the three tabs are wider than the screen: they scroll sideways, none is cut.
        <SwipeLockedScrollView showsHorizontalScrollIndicator={false} style={tabRowStyle}>
          {sourceTabs}
        </SwipeLockedScrollView>
      ) : (
        sourceTabs
      )}
      {!showAlbumList && (tab !== "recent" || album !== null) && photos.length > 0 ? (
        <Inset x="lg">
          {/* The dock says how many are picked, so the row holds no count. It wraps at large text. */}
          <Inline justify={album !== null ? "between" : "end"} align="center" gap="sm" wrap>
            {album !== null ? (
              <Pressable
                testID="pick-album-switch"
                accessibilityLabel={copy.capture.pick.allAlbums}
                onPress={() => setAlbum(null)}
              >
                <Inline gap="xs" align="center">
                  <Text variant="heading" numberOfLines={1}>
                    {album.title}
                  </Text>
                  <Icon name="chevron-down" size="sm" />
                </Inline>
              </Pressable>
            ) : null}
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
        </Inset>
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
          contentContainerStyle={[grid.content, footer.gridEnd]}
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
      <View style={footer.dock} pointerEvents="box-none">
        <LinearGradient
          colors={[footer.fadeFrom, theme.color.canvas]}
          style={footer.fade}
          pointerEvents="none"
        />
        <View style={footer.panel}>
          {failed > 0 ? (
            <Banner variant="error" title={copy.capture.pick.failed(failed)} testID="pick-failed" />
          ) : null}
          <Button
            label={pickButtonLabel(picked.length)}
            testID="pick-confirm"
            disabled={picked.length === 0}
            loading={exporting}
            onPress={() => void confirm()}
          />
        </View>
      </View>
    </Screen>
  );
}
