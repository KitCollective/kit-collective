import type { FastifyCorsOptions } from "@fastify/cors";

const LOCAL_EXPO_ORIGINS = [
  "http://localhost:8081",
  "http://localhost:19006",
  "http://127.0.0.1:8081",
  "http://127.0.0.1:19006",
] as const;

const LOCAL_ADMIN_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"] as const;

/** The Astro site in `apps/web` (`astro dev`), which posts the waitlist form. */
const LOCAL_WEB_ORIGINS = ["http://localhost:4321", "http://127.0.0.1:4321"] as const;

/**
 * Allowed browser origins for credentialed CORS.
 * Production/staging must set CORS_ALLOWED_ORIGINS explicitly.
 */
export function corsAllowedOrigins(): readonly string[] | false {
  const raw = process.env.CORS_ALLOWED_ORIGINS?.trim();
  if (raw) {
    return raw
      .split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);
  }

  if (process.env.NODE_ENV === "production") {
    return false;
  }

  return [...LOCAL_EXPO_ORIGINS, ...LOCAL_ADMIN_ORIGINS, ...LOCAL_WEB_ORIGINS];
}

export function isCorsOriginAllowed(origin: string | undefined): boolean {
  if (!origin) {
    return true;
  }

  const allowed = corsAllowedOrigins();
  if (allowed === false) {
    return false;
  }

  return allowed.includes(origin);
}

/** What the API tells a browser on another origin. `main.ts` and its test use this one value. */
export const corsOptions: FastifyCorsOptions = {
  origin: (origin, callback) => {
    callback(null, isCorsOriginAllowed(origin));
  },
  // The plugin's own default is GET, HEAD and POST, which blocks every change from Admin.
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
  credentials: true,
};
