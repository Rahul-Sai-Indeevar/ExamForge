import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ListChecks, Sparkles } from "lucide-react";
import { GenerateTestForm } from "@/components/generation/generate-test-form";
import { requireUser } from "@/lib/auth";
import { getGenerationQuota } from "@/lib/generation/quota";
import {
  generationQuotaResetsAt,
  resolveGenerationDailyLimit,
} from "@/lib/generation/quota-policy";
import type { GenerationQuotaInfo } from "@/lib/generation/schema";

export const metadata: Metadata = {
  title: "Generate a test with AI",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

async function loadQuota(userId: string): Promise<GenerationQuotaInfo> {
  try {
    return await getGenerationQuota(userId);
  } catch (error) {
    console.error("Could not load generation quota:", error);
    const limit = resolveGenerationDailyLimit();
    return {
      limit,
      used: 0,
      remaining: limit,
      resetsAt: generationQuotaResetsAt(new Date()).toISOString(),
    };
  }
}

export default async function GenerateTestPage() {
  const user = await requireUser();
  const quota = await loadQuota(user.id);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/tests"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
        >
          <ArrowLeft className="size-3.5" /> My tests
        </Link>
        <div className="mt-3 flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-400/10 shadow-[0_0_30px_-12px_rgba(167,139,250,0.75)] ring-1 ring-violet-400/20">
            <Sparkles className="size-5 text-violet-300" aria-hidden />
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            Generate a test with AI
          </h1>
        </div>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Describe a topic, how many questions you want and how long students should get. Gemini
          drafts the questions, options, answer keys and explanations for you to review.
        </p>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <GenerateTestForm initialQuota={quota} />

        <aside className="space-y-4">
          <section className="glow-frame card-surface rounded-xl p-4">
            <div className="flex items-center gap-2">
              <ListChecks className="size-4 text-emerald-300" aria-hidden />
              <h2 className="text-sm font-semibold text-slate-100">How generation works</h2>
            </div>
            <ol className="mt-3 space-y-2.5 text-sm text-slate-400">
              <li className="flex gap-2">
                <span className="font-mono text-xs text-emerald-300">1</span>
                <span>Set the topics, style, difficulty, question count and duration.</span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-xs text-emerald-300">2</span>
                <span>
                  Gemini writes an original draft with options, a single answer key and an
                  explanation for every question.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-xs text-emerald-300">3</span>
                <span>
                  The draft opens in Review Studio as a private test. Edit anything, then publish
                  when you are satisfied.
                </span>
              </li>
            </ol>
          </section>

          <section
            className="rounded-xl border border-violet-400/25 bg-violet-400/8 p-4 text-sm text-violet-100"
            data-testid="ai-disclosure"
          >
            <p className="flex items-center gap-2 font-medium text-violet-200">
              <Sparkles className="size-4" aria-hidden /> AI-generated content disclosure
            </p>
            <p className="mt-2 text-xs leading-relaxed text-violet-100/80">
              Generated questions, answer keys and explanations can be inaccurate or incomplete.
              Every generated test carries a visible AI-generated label, including after publishing,
              so students know to review feedback and report issues.
            </p>
            <ul className="mt-2 space-y-1 text-xs text-violet-100/80">
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 size-3 shrink-0" aria-hidden /> Review the draft
                before sharing it.
              </li>
              <li className="flex items-start gap-1.5">
                <CheckCircle2 className="mt-0.5 size-3 shrink-0" aria-hidden /> Daily limit:{" "}
                {quota.limit} generation{quota.limit === 1 ? "" : "s"} per user, reset at 00:00 UTC.
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
