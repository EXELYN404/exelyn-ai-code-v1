import { supabase } from './supabase';

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '')
  || import.meta.env.BASE_URL.replace(/\/$/, '');
const BASE = API_BASE;
const TOKEN_KEY = 'exelyn_dashboard_token';

export async function getToken(): Promise<string | null> {
  try {
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      return data.session?.access_token ?? null;
    }
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}
export function setToken(token: string): void {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* ignore */ }
}
export function clearToken(): void {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
}

export const UNAUTHORIZED_EVENT = 'exelyn-ai:unauthorized';

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const token = await getToken();
  const headers = new Headers(options?.headers);
  const isFormData = typeof FormData !== 'undefined' && options?.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: { message: res.statusText } }));
    if (res.status === 401 && (body.error?.type === 'authentication_error' || body.error === 'Unauthorized')) {
      clearToken();
      if (supabase) await supabase.auth.signOut().catch(() => {});
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }
    const message = typeof body.error === 'string' ? body.error : body.error?.message;
    const err = new Error(message || `HTTP ${res.status}`) as ApiError;
    err.status = res.status;
    err.code = body.error?.type;
    throw err;
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  try { return JSON.parse(text) as T; } catch {
    throw new Error(`Expected JSON from ${path} but got a non-JSON response. Check VITE_API_URL / API routing.`);
  }
}

export async function logout(): Promise<void> {
  try { if (supabase) await supabase.auth.signOut(); } catch {}
  clearToken();
  window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
}
