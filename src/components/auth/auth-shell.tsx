import React from "react";
import { Link } from "react-router";
import { ExelynLockup } from "#/components/brand/exelyn-logo";

/**
 * Chrome shared by the three auth screens: a single centred card on a matte
 * canvas with the radial highlight the legacy EXELYN login used.
 */
export function AuthShell({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#0B0B0D] px-5 py-10 text-[#EDEDF0]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_30%,rgba(255,255,255,0.07),transparent_72%)]" />
      <div className="relative w-full max-w-[420px]">
        <Link
          to="/"
          className="mb-8 flex justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/20"
        >
          <ExelynLockup markSize={26} className="text-white" />
        </Link>
        <div className="rounded-3xl border border-white/[0.08] bg-[#121215]/90 p-7 shadow-[0_24px_80px_rgba(0,0,0,0.55)] backdrop-blur-xl">
          {children}
        </div>
        {subtitle ? (
          <p className="mt-5 text-center text-[11px] leading-relaxed text-[#71717A]">
            {subtitle}
          </p>
        ) : null}
      </div>
    </main>
  );
}

export function AuthField({
  id,
  label,
  type = "text",
  value,
  onChange,
  autoComplete,
  placeholder,
  hint,
  invalid,
  children,
}: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  hint?: React.ReactNode;
  invalid?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-[#C9C9D1]">
          {label}
        </label>
        {hint}
      </div>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        className="h-10 w-full rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-[#EDEDF0] outline-none transition-colors placeholder:text-[#71717A] focus:border-white/25 focus:bg-white/[0.05] aria-[invalid=true]:border-red-500/50"
      />
      {children}
    </div>
  );
}

export function AuthError({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-200"
    >
      {children}
    </p>
  );
}

export function AuthNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-[#C9C9D1]">
      {children}
    </p>
  );
}
