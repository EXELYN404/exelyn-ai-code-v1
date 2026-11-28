import React from "react";
import { Link, useNavigate } from "react-router";
import { Loader2 } from "lucide-react";
import { requireSupabase } from "#/lib/supabase";
import { useDocumentTitle } from "#/hooks/use-document-title";
import {
  AuthError,
  AuthField,
  AuthNotice,
  AuthShell,
} from "#/components/auth/auth-shell";

/**
 * Target of the Supabase password-recovery email. The recovery link signs the
 * user in with a short-lived session, so `updateUser` is all that is left.
 */
export default function ResetPasswordRoute() {
  useDocumentTitle("Set a new password · EXELYN AI");
  const navigate = useNavigate();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setError("Use at least 8 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { error: updateError } = await requireSupabase().auth.updateUser({
        password,
      });
      if (updateError) throw updateError;
      setDone(true);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not update password",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="text-lg font-semibold tracking-tight">
        Set a new password
      </h1>
      <p className="mt-1.5 mb-6 text-sm leading-relaxed text-[#9A9AA3]">
        Choose a password for your EXELYN AI account.
      </p>
      {done ? (
        <div className="space-y-4">
          <AuthNotice>Password updated. You can sign in now.</AuthNotice>
          <button
            type="button"
            onClick={() => navigate("/login", { replace: true })}
            className="h-10 w-full rounded-xl bg-[#EDEDF0] text-sm font-medium text-[#0B0B0D] transition-colors hover:bg-white"
          >
            Go to sign in
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <AuthField
            id="new-password"
            label="New password"
            type="password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder="At least 8 characters"
          />
          <AuthField
            id="confirm-password"
            label="Confirm password"
            type="password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            placeholder="Repeat the password"
          />
          {error ? <AuthError>{error}</AuthError> : null}
          <button
            type="submit"
            disabled={busy}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#EDEDF0] text-sm font-medium text-[#0B0B0D] transition-colors hover:bg-white disabled:opacity-60"
          >
            {busy ? (
              <Loader2 size={15} className="animate-spin" aria-hidden />
            ) : null}
            Update password
          </button>
        </form>
      )}
      <div className="mt-5 text-xs text-[#9A9AA3]">
        <Link to="/login" className="transition-colors hover:text-white">
          Back to sign in
        </Link>
      </div>
    </AuthShell>
  );
}
