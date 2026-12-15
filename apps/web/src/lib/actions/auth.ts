"use server";

import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import type { AuthState } from "@/lib/auth-types";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { credentialsSchema, signUpSchema } from "@/lib/validation";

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

function safeNext(value: FormDataEntryValue | null): string {
  if (typeof value !== "string") return "/dashboard";
  if (!value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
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

  const supabase = await createServerSupabaseClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback`,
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
    return {
      message:
        "Check your inbox to confirm your email, then come back and log in. (Email confirmation is disabled in the recommended setup.)",
    };
  }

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

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    if (error.message === "Invalid login credentials") {
      return { error: "Email or password is incorrect." };
    }
    if (error.message.toLowerCase().includes("email not confirmed")) {
      return { error: "Confirm your email first, then log in." };
    }
    return { error: error.message };
  }

  redirect(safeNext(formData.get("next")));
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  }

  redirect("/");
}
