"use server";

import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import type { AuthState } from "@/lib/auth-types";
import { captureError, trackEvent } from "@/lib/observability";
import { consumeRateLimit } from "@/lib/rate-limit";
import { safeNextPath } from "@/lib/redirect";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { credentialsSchema, emailSchema, passwordSchema, signUpSchema } from "@/lib/validation";

function toFieldErrors(error: ZodError): Record<string, string> {
  const fieldErrors = error.flatten().fieldErrors;
  const result: Record<string, string> = {};

  for (const [field, messages] of Object.entries(fieldErrors)) {
    const first = messages?.[0];
    if (first) result[field] = first;
  }

  return result;
}

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function tooManyMessage(retryAfterSeconds: number, action: string): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many ${action} attempts. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

export async function signUpAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured. Add your keys to apps/web/.env.local." };
  }

  const parsed = signUpSchema.safeParse({
    username: read(formData, "username"),
    email: read(formData, "email"),
    password: read(formData, "password"),
  });

  if (!parsed.success) {
    return { fieldErrors: toFieldErrors(parsed.error) };
  }

  const limit = await consumeRateLimit("auth:signup", parsed.data.email);
  if (!limit.allowed) {
    return { error: tooManyMessage(limit.retryAfterSeconds, "signup") };
  }

  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appUrl()}/auth/callback?next=/dashboard`,
      data: {
        username: parsed.data.username,
        display_name: parsed.data.username,
      },
    },
  });

  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes("already registered") || message.includes("already exists")) {
      return { error: "An account with this email already exists. Try logging in instead." };
    }
    return { error: error.message };
  }

  if (!data.session) {
    await trackEvent("signup_pending_confirmation", { category: "funnel" });
    return {
      message:
        "Check your inbox to confirm your email, then come back and log in. If it does not arrive, check your spam folder.",
    };
  }

  await trackEvent("signup_completed", {
    category: "funnel",
    userId: data.user?.id,
    path: "/signup",
  });
  redirect("/dashboard");
}

export async function signInAction(_state: AuthState, formData: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured. Add your keys to apps/web/.env.local." };
  }

  const parsed = credentialsSchema.safeParse({
    email: read(formData, "email"),
    password: read(formData, "password"),
  });

  if (!parsed.success) {
    return { fieldErrors: toFieldErrors(parsed.error) };
  }

  const limit = await consumeRateLimit("auth:signin", parsed.data.email);
  if (!limit.allowed) {
    return { error: tooManyMessage(limit.retryAfterSeconds, "login") };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (error.message === "Invalid login credentials") {
      return { error: "Email or password is incorrect." };
    }
    if (error.message.toLowerCase().includes("email not confirmed")) {
      return { error: "Confirm your email first, then log in." };
    }
    return { error: error.message };
  }

  await trackEvent("login_completed", {
    category: "funnel",
    userId: data.user?.id,
    path: "/login",
  });
  redirect(safeNextPath(read(formData, "next")));
}

export async function requestPasswordResetAction(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured. Add your keys to apps/web/.env.local." };
  }

  const parsed = emailSchema.safeParse(read(formData, "email"));
  if (!parsed.success) {
    return {
      fieldErrors: { email: parsed.error.issues[0]?.message ?? "Enter a valid email address" },
    };
  }

  const limit = await consumeRateLimit("auth:password-reset", parsed.data);
  if (!limit.allowed) {
    return { error: tooManyMessage(limit.retryAfterSeconds, "password reset") };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${appUrl()}/auth/callback?next=/reset-password`,
  });

  if (error) {
    await captureError("password_reset_request_failed", error, { path: "/forgot-password" });
  }

  await trackEvent("password_reset_requested", { category: "action", path: "/forgot-password" });
  return {
    message:
      "If an account exists for that email, we sent a password reset link. Check your inbox and spam folder.",
  };
}

export async function updatePasswordAction(
  _state: AuthState,
  formData: FormData,
): Promise<AuthState> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase is not configured. Add your keys to apps/web/.env.local." };
  }

  const password = read(formData, "password");
  const confirmPassword = read(formData, "confirmPassword");
  const parsed = passwordSchema.safeParse(password);
  const fieldErrors: Record<string, string> = {};

  if (!parsed.success) {
    fieldErrors.password = parsed.error.issues[0]?.message ?? "Choose a valid password";
  }
  if (password !== confirmPassword) {
    fieldErrors.confirmPassword = "Passwords do not match";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error: "Your reset link is invalid or has expired. Request a new password reset link.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    await captureError("password_update_failed", error, {
      userId: user.id,
      path: "/reset-password",
    });
    return {
      error:
        "Could not update your password. Your reset link may have expired; request a new reset link and try again.",
    };
  }

  await trackEvent("password_updated", {
    category: "action",
    userId: user.id,
    path: "/reset-password",
  });
  try {
    await supabase.auth.signOut();
  } catch (signOutError) {
    console.error("Could not sign out after password reset:", signOutError);
  }
  redirect("/login?reset=1");
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  }

  redirect("/");
}
