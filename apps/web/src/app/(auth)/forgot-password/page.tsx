import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/password-reset-forms";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Request a password reset link for your ExamForge account.",
};

export default function ForgotPasswordPage() {
  const configured = isSupabaseConfigured();

  return (
    <div className="w-full max-w-md">
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Reset your password</h1>
        <p className="mt-2 text-sm text-slate-400">
          Enter your account email and we will send a secure link to choose a new password.
        </p>
      </div>

      <div className="card-surface glow-frame rounded-2xl p-6 shadow-2xl shadow-[color:var(--shadow-color)]">
        <ForgotPasswordForm configured={configured} />
      </div>

      <p className="mt-6 text-center text-xs text-slate-500">
        For security we do not reveal whether an email is registered.
      </p>
    </div>
  );
}
