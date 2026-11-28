import React from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "#/lib/auth";
import { LoadingSpinner } from "#/components/shared/loading-spinner";

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

export function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

/**
 * Supabase session gate for the app routes. A build without Supabase env vars
 * has no auth to check, so it stays open (demo mode) instead of dead-ending.
 */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { configured, loading, session } = useAuth();
  const location = useLocation();

  if (!configured) return <>{children}</>;

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#0B0B0D]">
        <LoadingSpinner size="large" />
      </main>
    );
  }

  if (!session) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  return <>{children}</>;
}
