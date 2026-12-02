import type { CatalogPickerItem } from "@kit/api-contract";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  searchCatalogClubs,
  searchCatalogCountries,
  searchCatalogLeagues,
  searchCatalogPlayers,
} from "@/api/catalog";
import { ListRow, SearchField } from "@/components/catalog-ui";
import type { GenvejeFacetKind } from "@/components/genveje-sheet-logic";
import {
  resolveFacetPickerTitle,
  resolveFacetSearchPlaceholder,
} from "@/components/genveje-sheet-logic";
import { IconButton } from "@/components/ui";
import { type Theme, useKitTheme } from "@/kit-theme";
import { copy } from "@/locales";
import { Text } from "@/ui";

type FacetPickerOverlayProps = {
  visible: boolean;
  facetKind: GenvejeFacetKind;
  accessToken: string;
  selectedId: string | null;
  mostUsed: CatalogPickerItem[];
  onSelect: (item: CatalogPickerItem) => void;
  onDismiss: () => void;
};

async function searchFacet(
  facetKind: GenvejeFacetKind,
  accessToken: string,
  query: string,
): Promise<CatalogPickerItem[]> {
  switch (facetKind) {
    case "country": {
      const response = await searchCatalogCountries(accessToken, query);
      return response.items;
    }
    case "league": {
      const response = await searchCatalogLeagues(accessToken, query);
      return response.items;
    }
    case "club": {
      const response = await searchCatalogClubs(accessToken, query);
      return response.clubs;
    }
    case "player": {
      const response = await searchCatalogPlayers(accessToken, query);
      return response.items;
    }
    default: {
      const neverKind: never = facetKind;
      return neverKind;
    }
  }
}

export function FacetPickerOverlay({
  visible,
  facetKind,
  accessToken,
  selectedId,
  mostUsed,
  onSelect,
  onDismiss,
}: FacetPickerOverlayProps) {
  const theme = useKitTheme();
  const styles = useMemo(() => facetPickerStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [results, setResults] = useState<CatalogPickerItem[]>([]);

  const runSearch = useCallback(
    async (searchQuery: string) => {
      if (!searchQuery.trim()) {
        setResults([]);
        return;
      }

      setSearching(true);
      setSearchError(false);
      try {
        const items = await searchFacet(facetKind, accessToken, searchQuery.trim());
        setResults(items);
      } catch {
        setSearchError(true);
      } finally {
        setSearching(false);
      }
    },
    [accessToken, facetKind],
  );

  useEffect(() => {
    if (!visible) {
      setQuery("");
      setResults([]);
      return;
    }

    const timer = setTimeout(() => {
      void runSearch(query);
    }, 300);

    return () => clearTimeout(timer);
  }, [query, visible, runSearch]);

  const showMostUsed = query.trim().length === 0 && mostUsed.length > 0;
  const rows = showMostUsed ? mostUsed : results;

  return (
    <Modal
      animationType={theme.motion.reduced ? "none" : "slide"}
      visible={visible}
      onRequestClose={onDismiss}
    >
      <View
        style={[
          styles.container,
          {
            backgroundColor: theme.color.canvas,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <View style={styles.header}>
          <IconButton name={copy.catalog.facet.back} icon="arrow-back" onPress={onDismiss} />
          <View style={styles.title}>
            <Text variant="title">{resolveFacetPickerTitle(facetKind)}</Text>
          </View>
          <IconButton name={copy.catalog.facet.close} icon="close" onPress={onDismiss} />
        </View>

        <View style={styles.body}>
          <SearchField
            variant="catalog"
            accessibilityLabel={resolveFacetSearchPlaceholder(facetKind)}
            placeholder={resolveFacetSearchPlaceholder(facetKind)}
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery("")}
          />

          {searchError ? (
            <Text variant="body" color="danger">
              {copy.catalog.facet.searchFailed}
            </Text>
          ) : null}

          {showMostUsed ? (
            <Text variant="caption" color="contentSecondary">
              {copy.catalog.facet.mostUsed}
            </Text>
          ) : null}

          {searching ? (
            <ActivityIndicator color={theme.color.fillPrimary} style={styles.loader} />
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled">
              {rows.map((row) => (
                <ListRow
                  key={row.id}
                  title={row.label}
                  selected={selectedId === row.id}
                  onPress={() => {
                    onSelect(row);
                    onDismiss();
                  }}
                />
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function facetPickerStyles(theme: Theme) {
  return StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.space.sm,
      paddingHorizontal: theme.space.lg,
      paddingBottom: theme.space.lg,
    },
    title: {
      flex: 1,
    },
    body: {
      flex: 1,
      paddingHorizontal: theme.space.lg,
      gap: theme.space.md,
    },
    loader: {
      marginTop: theme.space.lg,
    },
  });
}
