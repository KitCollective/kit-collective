import { Fragment, type ReactNode } from "react";
import { ActivityIndicator, Modal, ScrollView } from "react-native";
import { captureScrollStyle } from "@/capture/capture-style";
import type { CatalogPickerRow } from "@/catalog/catalogPickerRow";
import { markPath, pickerRowSide } from "@/catalog/side-mark";
import { useMarks } from "@/catalog/use-mark";
import { useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { useReduceMotion } from "@/theme/use-reduce-motion";
import { Banner, ChoiceRow, Crest, DrillHeader, Inset, Screen, SearchField, Text } from "@/ui";

type CatalogPickerModalProps = {
  visible: boolean;
  title: string;
  searchPlaceholder: string;
  query: string;
  onQueryChange: (query: string) => void;
  items: CatalogPickerRow[];
  selectedId: string | null;
  loading?: boolean;
  errorMessage?: string | null;
  noticeMessage?: string | null;
  emptyMessage?: string;
  searchable?: boolean;
  /** Rows lead with a crest, for clubs and national teams. */
  crests?: boolean;
  onSelect: (item: CatalogPickerRow) => void;
  onDismiss: () => void;
  /**
   * Replaces the default row, e.g. to lead with a Number emblem. The picker still owns the
   * selection: call `onPress` to select the row.
   */
  renderRow?: (
    item: CatalogPickerRow,
    row: { selected: boolean; onPress: () => void },
  ) => ReactNode;
  /** Beside the title on the close row, e.g. the crest of the club a season belongs to. */
  titleMark?: ReactNode;
  /** One line under the title, e.g. the club a season belongs to. */
  titleCaption?: string | null;
  /** Stays put above the rows, e.g. the decade tabs. */
  header?: ReactNode;
  /** Scrolls with the rows, above the first, e.g. a way to remove the current choice. */
  listHeader?: ReactNode;
  /** iOS: fires once the Modal has left the screen, so the next surface can be presented. */
  onModalHide?: () => void;
};

/**
 * Full-screen catalog picker used for club, season, player and badge (boards Tilføj · Vælg klub
 * eller landshold and Vælg sæson). Luk (X) sits top-left with the title beside it: not a Sheet.
 */
export function CatalogPickerModal({
  visible,
  title,
  searchPlaceholder,
  query,
  onQueryChange,
  items,
  selectedId,
  loading = false,
  errorMessage = null,
  noticeMessage = null,
  emptyMessage = copy.catalog.picker.noResults,
  searchable = true,
  crests = false,
  onSelect,
  onDismiss,
  renderRow,
  titleMark,
  titleCaption,
  header,
  listHeader,
  onModalHide,
}: CatalogPickerModalProps) {
  const theme = useKitTheme();
  const reduceMotion = useReduceMotion();
  const scroll = captureScrollStyle(theme);
  const mark = useMarks();

  return (
    <Modal
      animationType={reduceMotion ? "none" : "slide"}
      visible={visible}
      presentationStyle="fullScreen"
      onRequestClose={onDismiss}
      onDismiss={onModalHide}
    >
      <Screen safeBottom avoidKeyboard>
        <DrillHeader
          title={title}
          mark={titleMark}
          caption={titleCaption}
          backIcon="close"
          backLabel={copy.catalog.picker.close}
          onBack={onDismiss}
        />

        {searchable ? (
          <SearchField
            placeholder={searchPlaceholder}
            clearLabel={copy.catalog.picker.clearSearch}
            value={query}
            onChangeText={onQueryChange}
          />
        ) : null}

        {header}

        {noticeMessage ? <Banner title={noticeMessage} /> : null}

        {errorMessage ? (
          <Inset all="lg">
            <Text variant="body" color="danger">
              {errorMessage}
            </Text>
          </Inset>
        ) : null}

        {loading ? (
          <Inset all="lg">
            <ActivityIndicator color={theme.color.contentPrimary} />
          </Inset>
        ) : (
          <ScrollView style={scroll.fill} keyboardShouldPersistTaps="handled">
            {listHeader}
            {items.length === 0 ? (
              <Inset all="lg">
                <Text variant="caption" color="contentSecondary">
                  {emptyMessage}
                </Text>
              </Inset>
            ) : (
              items.map((item) => {
                const selected = selectedId === item.id;
                if (renderRow) {
                  return (
                    <Fragment key={item.id}>
                      {renderRow(item, { selected, onPress: () => onSelect(item) })}
                    </Fragment>
                  );
                }
                const { uri, headers } = mark(markPath(pickerRowSide(item)));
                return (
                  <ChoiceRow
                    key={item.id}
                    title={item.label}
                    helper={
                      item.meta ??
                      (item.kind === "national_team" ? copy.catalog.picker.nationalTeam : null)
                    }
                    leading={
                      crests ? (
                        <Crest uri={uri} headers={headers} name={item.label} size="md" />
                      ) : null
                    }
                    testID={`catalog-picker-row-${item.label}`}
                    selected={selected}
                    onPress={() => onSelect(item)}
                  />
                );
              })
            )}
          </ScrollView>
        )}
      </Screen>
    </Modal>
  );
}
