import { Navigate } from "react-router";
import { AuthForm } from "#/components/auth/auth-form";
import { useAuth } from "#/lib/auth";

export default function RegisterRoute() {
  const { configured, loading, session } = useAuth();

  if (configured && loading) {
    return <main className="min-h-dvh bg-[#0B0B0D]" />;
  }

  if (configured && session) {
    return <Navigate to="/conversations" replace />;
  }

  return <AuthForm mode="signup" />;
}
