import type { CollectionExportFormat } from "@kit/api-contract";
import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import Toast from "react-native-toast-message";
import { fetchCollectionJerseys } from "@/api/collection";
import { useAuth } from "@/auth/AuthProvider";
import { copy } from "@/locales";
import { DockedBody } from "@/profile/bottom-dock";
import { shareCollectionExport } from "@/profile/export-api";
import { ExportPaper } from "@/profile/export-paper";
import { exportDate, exportPreview } from "@/profile/export-view-model";
import { ProfileScroll } from "@/profile/profile-scroll";
import { useLoaded } from "@/profile/use-loaded";
import {
  Button,
  DrillHeader,
  EmptyState,
  Inset,
  Screen,
  SegmentedControl,
  Stack,
  Text,
} from "@/ui";

export default function ExportCollectionScreen() {
  const router = useRouter();
  const { accessToken, user } = useAuth();
  const [format, setFormat] = useState<CollectionExportFormat>("pdf");
  const [fetching, setFetching] = useState(false);
  const text = copy.settings.exportScreen;

  const load = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Signed out");
    }
    return (await fetchCollectionJerseys(accessToken)).jerseys;
  }, [accessToken]);
  const { state, reload } = useLoaded(load);

  async function fetchList(token: string) {
    setFetching(true);
    try {
      await shareCollectionExport(token, format);
    } catch {
      Toast.show({ type: "kitError", position: "bottom", text1: text.failed });
    } finally {
      setFetching(false);
    }
  }

  const jerseys = state.status === "ready" ? state.value : null;
  const preview = jerseys ? exportPreview(jerseys) : null;

  return (
    <Screen testID="profile-export">
      <DrillHeader title={text.title} backLabel={copy.profile.back} onBack={() => router.back()} />
      {state.status === "error" ? (
        <EmptyState
          title={copy.profile.loadFailed}
          action={{ label: copy.profile.retry, onPress: reload }}
        />
      ) : null}
      {jerseys?.length === 0 ? (
        <Inset x="lg" y="lg">
          <Stack gap="sm">
            <Text variant="title" accessibilityRole="header">
              {text.emptyTitle}
            </Text>
            <Text variant="body" color="contentSecondary">
              {text.emptyBody}
            </Text>
          </Stack>
        </Inset>
      ) : null}
      {preview && jerseys && jerseys.length > 0 && accessToken && user ? (
        <DockedBody
          dock={
            <>
              <SegmentedControl
                grow
                label={text.format}
                value={format}
                onChange={setFormat}
                options={[
                  { value: "pdf", label: text.pdf, testID: "export-pdf" },
                  { value: "csv", label: text.csv, testID: "export-csv" },
                ]}
              />
              <Button
                label={text.fetch}
                loading={fetching}
                onPress={() => void fetchList(accessToken)}
                testID="export-fetch"
              />
            </>
          }
        >
          <ProfileScroll>
            <Inset x="lg" y="lg">
              <Stack gap="xs">
                <Text variant="title" accessibilityRole="header">
                  {preview.title}
                </Text>
                <Text variant="body" color="contentSecondary">
                  {text.caption}
                </Text>
              </Stack>
            </Inset>
            <ExportPaper
              handle={user.handle}
              date={exportDate(new Date())}
              preview={preview}
              accessToken={accessToken}
            />
          </ProfileScroll>
        </DockedBody>
      ) : null}
    </Screen>
  );
}
