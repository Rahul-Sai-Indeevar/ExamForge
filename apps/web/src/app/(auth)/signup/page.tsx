import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Create account",
  description: "Create an ExamForge account to build, take and share timed mock tests.",
};

export default function SignUpPage() {
  const configured = isSupabaseConfigured();

  return (
    <div className="w-full max-w-md">
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Create your account</h1>
        <p className="mt-2 text-sm text-slate-400">
          Free while in beta. Build tests from your own question papers and track every attempt.
        </p>
      </div>

      <div className="card-surface glow-frame rounded-2xl p-6 shadow-2xl shadow-[color:var(--shadow-color)]">
        <AuthForm mode="signup" configured={configured} />
      </div>

      <div className="mt-6 space-y-2 text-center text-xs text-slate-500">
        <p>No credit card. Free-tier infrastructure, built in public.</p>
        <p>
          Only upload material you have the right to share. By creating an account you agree to our{" "}
          <Link href="/terms" className="text-slate-400 hover:text-slate-300">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-slate-400 hover:text-slate-300">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
