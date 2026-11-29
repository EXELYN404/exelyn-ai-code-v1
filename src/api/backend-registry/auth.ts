import type { Backend } from "./types";

/** Marker apiKey for the same-origin serverless runtime (`/api/*` on Vercel). */
export const SERVERLESS_SESSION_TOKEN = "__supabase_session__";

let cachedToken: string | null = null;

/** Keeps the serverless runtime token fresh without a storage round trip. */
export function setServerlessSessionToken(token: string | null): void {
  cachedToken = token;
}

/**
 * Supabase persists its session in `sb-<ref>-auth-token`. Reading it straight
 * from storage keeps header building synchronous for the many call sites that
 * cannot await.
 */
export function resolveServerlessToken(): string | null {
  return cachedToken ?? readStoredSupabaseToken();
}

function readStoredSupabaseToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as {
        access_token?: string;
        currentSession?: { access_token?: string };
      };
      const token = parsed.access_token ?? parsed.currentSession?.access_token;
      if (token) return token;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Build the auth headers to send to a backend.
 *
 * The serverless runtime expects the Supabase access token as a bearer token;
 * a local agent-server uses `X-Session-API-Key` and Cloud a bearer token too.
 */
export function buildAuthHeaders(backend: Backend): Record<string, string> {
  if (backend.kind === "cloud" && backend.authMode === "cookie") return {};

  if (backend.apiKey === SERVERLESS_SESSION_TOKEN) {
    const token = resolveServerlessToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  if (!backend.apiKey) return {};
  if (backend.kind === "cloud") {
    return { Authorization: `Bearer ${backend.apiKey}` };
  }
  return { "X-Session-API-Key": backend.apiKey };
}
