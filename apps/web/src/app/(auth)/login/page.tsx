import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "@/components/auth-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to ExamForge to take timed mock tests and track your improvement.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const configured = isSupabaseConfigured();

  return (
    <div className="w-full max-w-md">
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Welcome back</h1>
        <p className="mt-2 text-sm text-slate-400">
          Log in to continue your attempts and see how you are improving.
        </p>
      </div>

      {error === "link" ? (
        <p className="mb-4 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          That sign-in link is invalid or has expired. Try logging in again.
        </p>
      ) : null}

      <div className="card-surface glow-frame rounded-2xl p-6 shadow-2xl shadow-[color:var(--shadow-color)]">
        <AuthForm mode="login" next={next ?? "/dashboard"} configured={configured} />
      </div>

      <p className="mt-6 text-center text-xs text-slate-500">
        By continuing you agree to keep uploaded exam content legal to share.{" "}
        <Link href="/#roadmap" className="text-slate-400 hover:text-slate-300">
          Learn more
        </Link>
      </p>
    </div>
  );
}
