import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

/**
 * A build is deployed, so it must know its API. Without this a build silently called the local
 * address that `src/api/client.ts` falls back to when Admin runs with `vite`.
 */
function requireApiBase(env: Record<string, string>): void {
  const value = env.VITE_API_BASE_URL ?? "";
  if (!URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) {
    throw new Error(
      "VITE_API_BASE_URL must be the lane API's /v1 address, e.g. https://api.example.com/v1, to build Admin.",
    );
  }
}

export default defineConfig(({ command, mode }) => {
  if (command === "build") {
    requireApiBase(loadEnv(mode, import.meta.dirname, "VITE_"));
  }
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
    },
  };
});
