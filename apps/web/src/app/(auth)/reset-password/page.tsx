import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/password-reset-forms";
import { getCurrentUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Choose a new password",
  description: "Set a new password for your ExamForge account.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const configured = isSupabaseConfigured();
  const user = configured ? await getCurrentUser() : null;

  return (
    <div className="w-full max-w-md">
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
          Choose a new password
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          {user?.email
            ? `You are resetting the password for ${user.email}.`
            : "Use the link from your reset email to choose a new password."}
        </p>
      </div>

      <div className="card-surface glow-frame rounded-2xl p-6 shadow-2xl shadow-[color:var(--shadow-color)]">
        {user ? (
          <ResetPasswordForm configured={configured} />
        ) : (
          <div className="space-y-4 text-center">
            <p
              role="alert"
              className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-sm text-amber-200"
            >
              That password reset link is invalid or has expired. Request a new link and try again.
            </p>
            <Link
              href="/forgot-password"
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
            >
              Request a new reset link
            </Link>
            <Link
              href="/login"
              className="block text-sm text-slate-400 transition hover:text-slate-200"
            >
              Back to log in
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
