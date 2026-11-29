import React from "react";
import type { Session, User } from "@supabase/supabase-js";
import { setServerlessSessionToken } from "#/api/backend-registry/auth";
import { isSupabaseConfigured, supabase } from "#/lib/supabase";

interface AuthContextValue {
  /** False when the build has no Supabase env vars — the app then runs as a demo. */
  configured: boolean;
  /** True until the persisted session has been read once. */
  loading: boolean;
  session: Session | null;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signInWithOAuth: (provider: "github" | "google") => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null);
  const [loading, setLoading] = React.useState(isSupabaseConfigured);

  React.useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session ?? null);
        setServerlessSessionToken(data.session?.access_token ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setServerlessSessionToken(next?.access_token ?? null);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = React.useMemo<AuthContextValue>(() => {
    const client = supabase;

    return {
      configured: isSupabaseConfigured,
      loading,
      session,
      user: session?.user ?? null,
      async signIn(email, password) {
        if (!client) throw new Error("Supabase is not configured.");
        const { error } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
      },
      async signUp(email, password) {
        if (!client) throw new Error("Supabase is not configured.");
        const { error } = await client.auth.signUp({ email, password });
        if (error) throw error;
      },
      async signInWithOAuth(provider) {
        if (!client) throw new Error("Supabase is not configured.");
        const { error } = await client.auth.signInWithOAuth({
          provider,
          options: { redirectTo: `${window.location.origin}/conversations` },
        });
        if (error) throw error;
      },
      async resetPassword(email) {
        if (!client) throw new Error("Supabase is not configured.");
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
      },
      async signOut() {
        if (!client) return;
        await client.auth.signOut();
      },
    };
  }, [loading, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
