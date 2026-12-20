"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@examforge/ui";
import { signInAction, signUpAction } from "@/lib/actions/auth";
import type { AuthState } from "@/lib/auth-types";

const initialState: AuthState = {};

interface AuthFormProps {
  mode: "login" | "signup";
  next?: string;
  configured: boolean;
}

export function AuthForm({ mode, next = "/dashboard", configured }: AuthFormProps) {
  const action = mode === "login" ? signInAction : signUpAction;
  const [state, formAction, pending] = useActionState(action, initialState);
  const isSignup = mode === "signup";

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {isSignup ? (
        <Field
          name="username"
          label="Username"
          type="text"
          autoComplete="username"
          placeholder="rahul_sharma"
          error={state.fieldErrors?.username}
          hint="Letters, numbers and underscores. Shown on leaderboards."
        />
      ) : null}

      <Field
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        error={state.fieldErrors?.email}
      />

      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete={isSignup ? "new-password" : "current-password"}
        placeholder={isSignup ? "At least 8 characters" : "Your password"}
        error={state.fieldErrors?.password}
        hint={isSignup ? "Use at least 8 characters." : undefined}
      />

      {!isSignup ? (
        <p className="-mt-2 text-right text-xs">
          <Link
            href="/forgot-password"
            className="font-medium text-slate-400 transition hover:text-emerald-300"
          >
            Forgot password?
          </Link>
        </p>
      ) : null}

      <input type="hidden" name="next" value={next} />

      {state.error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200"
        >
          {state.error}
        </p>
      ) : null}

      {state.message ? (
        <p className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">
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
        {pending ? "Please wait…" : isSignup ? "Create account" : "Log in"}
      </Button>

      <p className="pt-1 text-center text-sm text-slate-400">
        {isSignup ? (
          <>
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-emerald-300 hover:text-emerald-200">
              Log in
            </Link>
          </>
        ) : (
          <>
            New to ExamForge?{" "}
            <Link href="/signup" className="font-medium text-emerald-300 hover:text-emerald-200">
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

interface FieldProps {
  name: string;
  label: string;
  type: string;
  autoComplete: string;
  placeholder?: string;
  error?: string;
  hint?: string;
}

function Field({ name, label, type, autoComplete, placeholder, error, hint }: FieldProps) {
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
        className="h-10 w-full rounded-lg border border-white/10 bg-white/5 px-3 text-sm text-slate-100 transition-all outline-none placeholder:text-slate-500 hover:border-white/20 focus:border-emerald-400/60 focus:bg-white/[0.07] focus:shadow-[0_0_0_4px_rgba(52,211,153,0.08)] focus:ring-2 focus:ring-emerald-400/20"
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
