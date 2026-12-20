"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@examforge/ui";
import { requestPasswordResetAction, updatePasswordAction } from "@/lib/actions/auth";
import type { AuthState } from "@/lib/auth-types";

const initialState: AuthState = {};

const inputClass =
  "h-10 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-sm text-slate-100 transition-all outline-none placeholder:text-slate-500 hover:border-white/20 focus:border-emerald-400/60 focus:bg-white/[0.07] focus:shadow-[0_0_0_4px_rgba(52,211,153,0.08)] focus:ring-2 focus:ring-emerald-400/20";

function ResetField({
  name,
  label,
  type,
  autoComplete,
  placeholder,
  error,
  hint,
}: {
  name: string;
  label: string;
  type: string;
  autoComplete: string;
  placeholder: string;
  error?: string;
  hint?: string;
}) {
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        required
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : hint ? hintId : undefined}
        className={inputClass}
      />
      {error ? (
        <p id={errorId} className="text-xs text-red-300">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function ForgotPasswordForm({ configured }: { configured: boolean }) {
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, initialState);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <ResetField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={state.fieldErrors?.email}
        hint="We will send a reset link if this email belongs to an account."
      />

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200"
        >
          {state.error}
        </p>
      ) : null}

      {state.message ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200"
        >
          {state.message}
        </p>
      ) : null}

      {!configured ? (
        <p className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          Supabase keys are missing. Add them to <code>apps/web/.env.local</code> and restart the
          dev server.
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending || !configured}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>

      <p className="pt-1 text-center text-sm text-slate-400">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-emerald-300 hover:text-emerald-200">
          Back to log in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm({ configured }: { configured: boolean }) {
  const [state, formAction, pending] = useActionState(updatePasswordAction, initialState);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <ResetField
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        error={state.fieldErrors?.password}
        hint="Use at least 8 characters."
      />
      <ResetField
        name="confirmPassword"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        placeholder="Repeat your new password"
        error={state.fieldErrors?.confirmPassword}
      />

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200"
        >
          {state.error}
        </p>
      ) : null}

      {!configured ? (
        <p className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          Supabase keys are missing. Add them to <code>apps/web/.env.local</code> and restart the
          dev server.
        </p>
      ) : null}

      <Button type="submit" className="w-full" disabled={pending || !configured}>
        {pending ? "Updating…" : "Update password"}
      </Button>

      <p className="pt-1 text-center text-sm text-slate-400">
        Link expired?{" "}
        <Link
          href="/forgot-password"
          className="font-medium text-emerald-300 hover:text-emerald-200"
        >
          Request a new one
        </Link>
      </p>
    </form>
  );
}
