import React from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Loader2 } from "lucide-react";
import { SiGithub, SiGoogle } from "react-icons/si";
import { useAuth } from "#/lib/auth";
import { useDocumentTitle } from "#/hooks/use-document-title";
import {
  AuthError,
  AuthField,
  AuthNotice,
  AuthShell,
} from "#/components/auth/auth-shell";

const PASSWORD_MIN = 8;

type Mode = "login" | "signup" | "forgot";

const COPY: Record<Mode, { title: string; lede: string; cta: string }> = {
  login: {
    title: "Sign in",
    lede: "Sign in to your EXELYN AI workspace.",
    cta: "Sign in",
  },
  signup: {
    title: "Create account",
    lede: "Create your EXELYN AI account to run agents, connect repos, and ship.",
    cta: "Create account",
  },
  forgot: {
    title: "Reset password",
    lede: "We’ll email you a link to set a new password.",
    cta: "Send reset link",
  },
};

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function AuthForm({ mode }: { mode: Mode }) {
  const { configured, signIn, signUp, resetPassword, signInWithOAuth } =
    useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next") || "/conversations";

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [attempted, setAttempted] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  const copy = COPY[mode];
  useDocumentTitle(`${copy.title} · EXELYN AI`);
  const emailError = !email.trim()
    ? "Required"
    : !isEmail(email)
      ? "Enter a valid email"
      : null;
  const passwordError =
    mode === "forgot"
      ? null
      : !password
        ? "Required"
        : password.length < PASSWORD_MIN
          ? `At least ${PASSWORD_MIN} characters`
          : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (emailError || passwordError) {
      setAttempted(true);
      return;
    }

    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        await signUp(email.trim(), password);
        navigate(`/login?next=${encodeURIComponent(next)}&verify=1`, {
          replace: true,
        });
        return;
      }
      if (mode === "login") {
        await signIn(email.trim(), password);
        navigate(next, { replace: true });
        return;
      }
      await resetPassword(email.trim());
      setSent(true);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Authentication failed",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!configured) {
    return (
      <AuthShell>
        <h1 className="text-lg font-semibold tracking-tight">{copy.title}</h1>
        <p className="mt-1.5 text-sm text-[#9A9AA3]">
          Authentication is not wired in this build.
        </p>
        <div className="mt-5 space-y-4">
          <AuthNotice>
            Set <code className="font-mono text-[11px]">VITE_SUPABASE_URL</code>{" "}
            and{" "}
            <code className="font-mono text-[11px]">
              VITE_SUPABASE_ANON_KEY
            </code>{" "}
            to enable sign in. Without them the app runs in demo mode.
          </AuthNotice>
          <button
            type="button"
            onClick={() => navigate("/conversations", { replace: true })}
            className="h-10 w-full rounded-xl bg-[#EDEDF0] text-sm font-medium text-[#0B0B0D] transition-colors hover:bg-white"
          >
            Continue to demo
          </button>
        </div>
      </AuthShell>
    );
  }

  if (mode === "forgot" && sent) {
    return (
      <AuthShell>
        <h1 className="text-lg font-semibold tracking-tight">{copy.title}</h1>
        <div className="mt-5 space-y-4">
          <AuthNotice>
            Reset email sent to <strong>{email.trim()}</strong>. Open the link
            to choose a new password.
          </AuthNotice>
          <Link
            to="/login"
            className="flex h-10 w-full items-center justify-center rounded-xl border border-white/10 text-sm text-[#EDEDF0] transition-colors hover:border-white/25"
          >
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="text-lg font-semibold tracking-tight">{copy.title}</h1>
      <p className="mt-1.5 mb-6 text-sm leading-relaxed text-[#9A9AA3]">
        {copy.lede}
      </p>

      {params.get("verify") ? (
        <div className="mb-4">
          <AuthNotice>
            Account created. Check your inbox to confirm the address, then sign
            in.
          </AuthNotice>
        </div>
      ) : null}

      {mode !== "forgot" ? (
        <>
          <div className="mb-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                void signInWithOAuth("github").catch(() =>
                  setError("Could not start GitHub sign in"),
                )
              }
              className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 text-sm text-[#EDEDF0] transition-colors hover:border-white/25"
            >
              <SiGithub size={15} aria-hidden />
              GitHub
            </button>
            <button
              type="button"
              onClick={() =>
                void signInWithOAuth("google").catch(() =>
                  setError("Could not start Google sign in"),
                )
              }
              className="flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 text-sm text-[#EDEDF0] transition-colors hover:border-white/25"
            >
              <SiGoogle size={15} aria-hidden />
              Google
            </button>
          </div>
          <div className="mb-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#5C5C66]">
            <span className="h-px flex-1 bg-white/10" />
            or
            <span className="h-px flex-1 bg-white/10" />
          </div>
        </>
      ) : null}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <AuthField
          id="auth-email"
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="username"
          placeholder="you@example.com"
          invalid={attempted && Boolean(emailError)}
        >
          {attempted && emailError ? (
            <span className="text-[11px] text-red-300">{emailError}</span>
          ) : null}
        </AuthField>

        {mode !== "forgot" ? (
          <AuthField
            id="auth-password"
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete={
              mode === "signup" ? "new-password" : "current-password"
            }
            placeholder={
              mode === "signup"
                ? `At least ${PASSWORD_MIN} characters`
                : "Your password"
            }
            invalid={attempted && Boolean(passwordError)}
            hint={
              mode === "login" ? (
                <Link
                  to="/forgot-password"
                  className="text-[11px] text-[#9A9AA3] transition-colors hover:text-white"
                >
                  Forgot password?
                </Link>
              ) : null
            }
          >
            {attempted && passwordError ? (
              <span className="text-[11px] text-red-300">{passwordError}</span>
            ) : null}
          </AuthField>
        ) : null}

        {error ? <AuthError>{error}</AuthError> : null}

        <button
          type="submit"
          disabled={busy}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#EDEDF0] text-sm font-medium text-[#0B0B0D] transition-colors hover:bg-white disabled:opacity-60"
        >
          {busy ? (
            <Loader2 size={15} className="animate-spin" aria-hidden />
          ) : null}
          {copy.cta}
        </button>
      </form>

      <div className="mt-5 flex items-center justify-between text-xs text-[#9A9AA3]">
        {mode === "login" ? (
          <Link to="/register" className="transition-colors hover:text-white">
            Create account
          </Link>
        ) : (
          <Link to="/login" className="transition-colors hover:text-white">
            Back to sign in
          </Link>
        )}
        {mode !== "login" ? (
          <Link to="/login" className="transition-colors hover:text-white">
            Sign in
          </Link>
        ) : null}
      </div>
    </AuthShell>
  );
}
