import { Redirect } from "expo-router";
import { useAuth } from "@/auth/AuthProvider";
import { RestoreFailedScreen } from "@/auth/restore-failed-screen";
import { LoadingScreen } from "./_layout";

export default function Index() {
  const { user, isLoading, restoreFailed, retryRestore } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!user && restoreFailed) {
    return <RestoreFailedScreen onRetry={retryRestore} />;
  }

  if (!user) {
    return <Redirect href="/(first-session)" />;
  }

  return <Redirect href="/(tabs)/collection" />;
}
