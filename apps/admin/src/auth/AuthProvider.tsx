import {
  type IdentityLinkedProvider,
  type IdentityMe,
  type IdentitySession,
  identityMeSchema,
  identitySessionSchema,
} from "@kit/api-contract";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiFetch, onBearerRefused } from "../api/client.js";
import { clearAuthenticatedBlobCache } from "../components/authenticated-image-cache.js";
import { clearClubSeasonDrillCache } from "../pages/club-season-cache.js";
import { IdentityAuthError, NO_STAFF_ACCESS_MESSAGE } from "./identity-auth-error.js";
import { identityAuthFetch } from "./identity-auth-fetch.js";

const STORAGE_KEY = "kit.admin.session";

type AuthState = {
  token: string;
  user: IdentityMe;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseStoredSession(raw: string): AuthState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) {
    return null;
  }

  if (typeof parsed.token !== "string" || parsed.token.length === 0) {
    return null;
  }

  const userResult = identityMeSchema.safeParse(parsed.user);
  if (!userResult.success) {
    return null;
  }

  return { token: parsed.token, user: userResult.data };
}

function persistAdminSession(sessionBody: IdentitySession): AuthState {
  if (sessionBody.user.role !== "admin") {
    // The session the API just opened is not kept; end it so it does not outlive the refusal.
    apiFetch("/identity/logout", {
      method: "POST",
      token: sessionBody.accessToken,
      keepalive: true,
    }).catch(() => undefined);
    throw new IdentityAuthError(403, NO_STAFF_ACCESS_MESSAGE);
  }
  return { token: sessionBody.accessToken, user: sessionBody.user };
}

type AuthContextValue = {
  token: string | null;
  user: IdentityMe | null;
  loading: boolean;
  /** The API refused the Bearer, so Staff did not choose to leave. */
  sessionExpired: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginSocial: (provider: IdentityLinkedProvider, idToken: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): AuthState | null {
  const raw = sessionStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    return parseStoredSession(raw);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  const forgetSession = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    clearAuthenticatedBlobCache();
    clearClubSeasonDrillCache();
    setSession(null);
  }, []);

  const startSession = useCallback((next: AuthState) => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSessionExpired(false);
    setSession(next);
  }, []);

  useEffect(
    () =>
      onBearerRefused((token) => {
        // Only the current Bearer counts: a late answer to an old one must not end a new session.
        if (readStoredSession()?.token === token) {
          forgetSession();
          setSessionExpired(true);
        }
      }),
    [forgetSession],
  );

  useEffect(() => {
    const stored = readStoredSession();
    if (!stored) {
      setLoading(false);
      return;
    }

    apiFetch<IdentityMe>("/identity/me", { token: stored.token })
      .then((user) => {
        const parsed = identityMeSchema.parse(user);
        if (parsed.role !== "admin") {
          forgetSession();
          return;
        }
        setSession({ token: stored.token, user: parsed });
      })
      .catch(forgetSession)
      .finally(() => setLoading(false));
  }, [forgetSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await identityAuthFetch("/identity/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const body = identitySessionSchema.parse(await response.json());
      startSession(persistAdminSession(body));
    },
    [startSession],
  );

  const loginSocial = useCallback(
    async (provider: IdentityLinkedProvider, idToken: string) => {
      const response = await identityAuthFetch("/identity/social", {
        method: "POST",
        body: JSON.stringify({ provider, idToken }),
      });
      const body = identitySessionSchema.parse(await response.json());
      startSession(persistAdminSession(body));
    },
    [startSession],
  );

  const logout = useCallback(() => {
    const token = readStoredSession()?.token;
    forgetSession();
    setSessionExpired(false);
    if (token) {
      // Staff is signed out here whatever the server answers.
      apiFetch("/identity/logout", { method: "POST", token, keepalive: true }).catch(
        () => undefined,
      );
    }
  }, [forgetSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      token: session?.token ?? null,
      user: session?.user ?? null,
      loading,
      sessionExpired,
      login,
      loginSocial,
      logout,
    }),
    [session, loading, sessionExpired, login, loginSocial, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
