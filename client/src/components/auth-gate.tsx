import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, clearToken, UNAUTHORIZED_EVENT } from '@/lib/api';
import { requireSupabase, supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { ExelynWordmark } from '@/components/brand/logo';
import { useI18n } from '@/i18n';
import { toast } from '@/lib/toast';
import { isEmail } from '@/lib/validate';

const PASSWORD_MIN = 8;

export interface PublicOidcStatus {
  enabled: boolean;
  providerName: string;
  passwordLoginDisabled: boolean;
  autoRedirect: boolean;
  canAutoProvision: boolean;
}

export interface AuthStatus {
  needsSetup: boolean;
  authenticated: boolean;
  email: string | null;
  desktop?: boolean;
  authSource?: 'password' | 'oidc' | 'desktop';
  hasLocalPassword?: boolean;
  reauthenticatedUntilMs?: number | null;
  oidc?: PublicOidcStatus;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main className="relative min-h-dvh flex items-center justify-center overflow-hidden bg-[#040406] px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_35%,rgba(255,255,255,0.08),transparent_72%)]" />
      <div className="relative w-full max-w-md">{children}</div>
    </main>
  );
}

type AuthMode = 'login' | 'signup' | 'reset';

function AuthForm({ onAuthed }: { onAuthed: () => void }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const emailError = !email.trim() ? t('validation.required') : !isEmail(email) ? t('validation.email') : null;
  const passwordError = mode === 'reset'
    ? null
    : !password
      ? t('validation.required')
      : password.length < PASSWORD_MIN
        ? t('validation.passwordMin', { min: PASSWORD_MIN })
        : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (emailError || passwordError) { setAttempted(true); return; }
    setBusy(true);
    setError('');
    try {
      const sb = requireSupabase();
      if (mode === 'signup') {
        const { error: err } = await sb.auth.signUp({ email: email.trim(), password });
        if (err) throw err;
        toast.success('Account created. Check your email if confirmation is required, then sign in.');
        setMode('login');
      } else if (mode === 'login') {
        const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
        onAuthed();
      } else {
        const redirectTo = `${window.location.origin}/`;
        const { error: err } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (err) throw err;
        setResetSent(true);
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Centered>
      <div className="mb-8 flex justify-center">
        <ExelynWordmark height={34} />
      </div>
      <div className="rounded-3xl border border-white/[0.08] bg-[#0B0B0D]/90 p-8 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl">
        <h1 className="text-lg font-semibold tracking-tight text-white">
          {mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Reset password' : 'Sign in'}
        </h1>
        <p className="mt-1.5 mb-6 text-sm text-zinc-400">
          {mode === 'signup'
            ? 'Create your EXELYN AI account to manage keys, routing, and usage.'
            : mode === 'reset'
              ? 'We’ll send a password reset link to your email.'
              : 'Sign in to your EXELYN AI dashboard.'}
        </p>

        {mode === 'reset' && resetSent ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-zinc-300">
              Password reset email sent. Check your inbox and follow the link.
            </p>
            <Button type="button" variant="outline" className="w-full" onClick={() => { setMode('login'); setResetSent(false); }}>
              Back to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label className="text-xs text-zinc-300" htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-invalid={attempted && !!emailError}
                className="bg-white/[0.03] border-white/10"
              />
              {attempted && <FieldError id="auth-email-error" error={emailError} />}
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-300" htmlFor="auth-password">Password</Label>
                <PasswordInput
                  id="auth-password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? `At least ${PASSWORD_MIN} characters` : 'Your password'}
                  aria-invalid={attempted && !!passwordError}
                  className="bg-white/[0.03] border-white/10"
                />
                {attempted && <FieldError id="auth-password-error" error={passwordError} />}
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </p>
            )}

            <Button type="submit" className="w-full h-10" disabled={busy}>
              {busy && <Loader2 className="animate-spin" aria-hidden />}
              {mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
            </Button>
          </form>
        )}

        <div className="mt-5 flex items-center justify-between text-xs text-zinc-400">
          {mode !== 'login' ? (
            <button type="button" className="hover:text-white transition-colors" onClick={() => { setMode('login'); setError(''); setAttempted(false); }}>
              Back to sign in
            </button>
          ) : (
            <button type="button" className="hover:text-white transition-colors" onClick={() => { setMode('signup'); setError(''); setAttempted(false); }}>
              Create account
            </button>
          )}
          {mode !== 'reset' && (
            <button type="button" className="hover:text-white transition-colors" onClick={() => { setMode('reset'); setError(''); setAttempted(false); }}>
              Forgot password?
            </button>
          )}
        </div>
      </div>
    </Centered>
  );
}

interface ChangeCredentialsModalProps {
  mode: 'password' | 'email';
  onClose: () => void;
}

export function ChangeCredentialsModal({ mode, onClose }: ChangeCredentialsModalProps) {
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newValue, setNewValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);

  const isPassword = mode === 'password';
  const newValueError = !newValue.trim()
    ? t('validation.required')
    : isPassword && newValue.length < PASSWORD_MIN
      ? t('validation.passwordMin', { min: PASSWORD_MIN })
      : !isPassword && !isEmail(newValue)
        ? t('validation.email')
        : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (newValueError) { setAttempted(true); return; }
    setBusy(true);
    setError('');
    try {
      const sb = requireSupabase();
      if (isPassword) {
        const { error: err } = await sb.auth.updateUser({ password: newValue });
        if (err) throw err;
        toast.success(t('auth.passwordChanged'));
      } else {
        const { error: err } = await sb.auth.updateUser({ email: newValue.trim() });
        if (err) throw err;
        toast.success('Email update requested. Check your inbox to confirm.');
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Update failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-sm rounded-3xl border border-white/[0.08] bg-[#0B0B0D] p-6 shadow-xl">
        <h2 className="text-base font-medium mb-1">{isPassword ? t('auth.changePassword') : t('auth.changeEmail')}</h2>
        <form onSubmit={submit} className="space-y-3 mt-4" noValidate>
          {!isPassword && (
            <p className="text-xs text-zinc-400">Supabase may require email confirmation for email changes.</p>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="cred-new-value">{isPassword ? t('auth.newPassword') : t('auth.newEmail')}</Label>
            {isPassword ? (
              <PasswordInput id="cred-new-value" autoComplete="new-password" value={newValue} onChange={e => setNewValue(e.target.value)} placeholder={t('auth.passwordPlaceholderSetup')} aria-invalid={attempted && !!newValueError} />
            ) : (
              <Input id="cred-new-value" type="email" autoComplete="email" value={newValue} onChange={e => setNewValue(e.target.value)} placeholder={t('auth.emailPlaceholder')} aria-invalid={attempted && !!newValueError} />
            )}
            {attempted && <FieldError error={newValueError} />}
          </div>
          {error && <p className="text-red-300 text-xs">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    const sb = supabase;
    if (!sb) { setLoading(false); setAuthed(false); return; }
    let mounted = true;
    sb.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setAuthed(!!data.session);
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      setAuthed(!!session);
      setLoading(false);
      if (!session) {
        clearToken();
        queryClient.clear();
      } else {
        queryClient.invalidateQueries();
      }
    });
    const onUnauthorized = () => { setAuthed(false); };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => { mounted = false; sub.subscription.unsubscribe(); window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized); };
  }, [queryClient]);

  function onAuthed() {
    setAuthed(true);
    queryClient.invalidateQueries();
  }

  if (loading) {
    return (
      <Centered>
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          {t('auth.loading')}
        </p>
      </Centered>
    );
  }

  if (!supabase) {
    return (
      <Centered>
        <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          Supabase client is not configured. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>.
        </div>
      </Centered>
    );
  }

  if (!authed) return <AuthForm onAuthed={onAuthed} />;
  return <>{children}</>;
}
