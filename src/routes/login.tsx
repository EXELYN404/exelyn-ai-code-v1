import { Navigate, useSearchParams } from "react-router";
import { AuthForm } from "#/components/auth/auth-form";
import { useAuth } from "#/lib/auth";

export default function LoginRoute() {
  const { configured, loading, session } = useAuth();
  const [params] = useSearchParams();
  const next = params.get("next") || "/conversations";

  if (configured && loading) {
    return <main className="min-h-dvh bg-[#0B0B0D]" />;
  }

  if (configured && session) {
    return <Navigate to={next} replace />;
  }

  return <AuthForm mode="login" />;
}
