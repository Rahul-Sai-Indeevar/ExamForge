"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { generateTestAction } from "@/lib/generation/actions";
import {
  MAX_GENERATED_QUESTIONS,
  MAX_GENERATION_DURATION,
  MIN_GENERATED_QUESTIONS,
  MIN_GENERATION_DURATION,
  type GenerationDifficulty,
  type GenerationQuotaInfo,
  type GenerationStyle,
} from "@/lib/generation/schema";

const progressMessages = [
  "Planning the question set and topic spread…",
  "Writing questions and options…",
  "Checking answer keys and explanations…",
  "Finishing the draft for Review Studio…",
];

function formatResetTime(resetsAt: string): string {
  const date = new Date(resetsAt);
  if (Number.isNaN(date.getTime())) return "00:00 UTC";
  return `${date.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  })} UTC`;
}

interface GenerateTestFormProps {
  initialQuota: GenerationQuotaInfo;
}

export function GenerateTestForm({ initialQuota }: GenerateTestFormProps) {
  const router = useRouter();
  const [topics, setTopics] = useState("");
  const [subject, setSubject] = useState("");
  const [examType, setExamType] = useState("");
  const [difficulty, setDifficulty] = useState<GenerationDifficulty>("medium");
  const [questionCount, setQuestionCount] = useState("20");
  const [durationMinutes, setDurationMinutes] = useState("30");
  const [style, setStyle] = useState<GenerationStyle>("mcq");
  const [instructions, setInstructions] = useState("");
  const [quota, setQuota] = useState(initialQuota);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progressIndex, setProgressIndex] = useState(0);

  useEffect(() => {
    if (!busy) {
      setProgressIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setProgressIndex((current) => (current + 1) % progressMessages.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [busy]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (quota.remaining <= 0) {
      setError(
        `Daily AI generation limit reached. Your allowance resets at ${formatResetTime(quota.resetsAt)}.`,
      );
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const result = await generateTestAction({
        topics,
        subject,
        examType,
        difficulty,
        questionCount: Number(questionCount),
        durationMinutes: Number(durationMinutes),
        style,
        instructions,
      });

      if (result.quota) setQuota(result.quota);

      if (!result.ok || !result.testId) {
        setError(result.error ?? "Could not generate the test. Please try again.");
        return;
      }

      router.push(`/dashboard/tests/${result.testId}/edit?generated=1`);
      router.refresh();
    } catch (cause) {
      console.error("Generation request failed:", cause);
      setError("Something went wrong while generating the test. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const exhausted = quota.remaining <= 0;

  return (
    <form
      onSubmit={onSubmit}
      className="glow-frame card-surface space-y-5 rounded-xl p-4 sm:p-5"
      noValidate
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-black/20 px-3 py-2 text-xs text-slate-300"
        data-testid="generation-quota"
      >
        <span>
          <span className="font-medium text-slate-100">
            {quota.remaining} of {quota.limit}
          </span>{" "}
          AI generations left today
        </span>
        <span className="text-slate-500">Resets at {formatResetTime(quota.resetsAt)}</span>
      </div>

      <Field
        label="Topics or chapter list"
        htmlFor="generate-topics"
        hint="List one or more topics, chapters or skills. The model spreads questions across them."
      >
        <Textarea
          id="generate-topics"
          data-testid="generate-topics"
          value={topics}
          onChange={(event) => setTopics(event.target.value)}
          placeholder="e.g. Photosynthesis, light reactions, Calvin cycle"
          maxLength={500}
          required
          disabled={busy}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject (optional)" htmlFor="generate-subject">
          <Input
            id="generate-subject"
            data-testid="generate-subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="Biology, Physics, Chemistry…"
            maxLength={60}
            disabled={busy}
          />
        </Field>
        <Field label="Exam type or level (optional)" htmlFor="generate-exam">
          <Input
            id="generate-exam"
            data-testid="generate-exam"
            value={examType}
            onChange={(event) => setExamType(event.target.value)}
            placeholder="NEET, JEE, CBSE Class 12…"
            maxLength={60}
            disabled={busy}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Question style" htmlFor="generate-style">
          <Select
            id="generate-style"
            data-testid="generate-style"
            value={style}
            onChange={(event) => setStyle(event.target.value as GenerationStyle)}
            disabled={busy}
          >
            <option value="mcq">All single-choice MCQs</option>
            <option value="mixed">Mixed question types</option>
          </Select>
        </Field>
        <Field label="Target difficulty" htmlFor="generate-difficulty">
          <Select
            id="generate-difficulty"
            data-testid="generate-difficulty"
            value={difficulty}
            onChange={(event) => setDifficulty(event.target.value as GenerationDifficulty)}
            disabled={busy}
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
            <option value="mixed">Mixed / balanced</option>
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Number of questions"
          htmlFor="generate-count"
          hint={`${MIN_GENERATED_QUESTIONS} to ${MAX_GENERATED_QUESTIONS} questions.`}
        >
          <Input
            id="generate-count"
            data-testid="generate-count"
            type="number"
            inputMode="numeric"
            min={MIN_GENERATED_QUESTIONS}
            max={MAX_GENERATED_QUESTIONS}
            step={1}
            value={questionCount}
            onChange={(event) => setQuestionCount(event.target.value)}
            disabled={busy}
            required
          />
        </Field>
        <Field
          label="Test duration (minutes)"
          htmlFor="generate-duration"
          hint={`${MIN_GENERATION_DURATION} to ${MAX_GENERATION_DURATION} minutes.`}
        >
          <Input
            id="generate-duration"
            data-testid="generate-duration"
            type="number"
            inputMode="numeric"
            min={MIN_GENERATION_DURATION}
            max={MAX_GENERATION_DURATION}
            step={5}
            value={durationMinutes}
            onChange={(event) => setDurationMinutes(event.target.value)}
            disabled={busy}
            required
          />
        </Field>
      </div>

      <Field
        label="Extra guidance (optional)"
        htmlFor="generate-instructions"
        hint="For example: include numerical problems, avoid rote definitions, focus on diagrams described in words."
      >
        <Textarea
          id="generate-instructions"
          data-testid="generate-instructions"
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          maxLength={500}
          className="min-h-18"
          disabled={busy}
        />
      </Field>

      {exhausted ? (
        <p
          className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200"
          data-testid="generation-exhausted"
        >
          You have used all {quota.limit} AI generations for today. The allowance resets at{" "}
          {formatResetTime(quota.resetsAt)}.
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          data-testid="generation-error"
          className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-400/10 px-3 py-2.5 text-sm text-red-200"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      ) : null}

      {busy ? (
        <div
          className="flex items-start gap-2 rounded-lg border border-violet-400/25 bg-violet-400/10 px-3 py-2.5 text-sm text-violet-100"
          role="status"
          aria-live="polite"
          data-testid="generate-progress"
        >
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
          <div>
            <p className="font-medium">Generating your draft with Gemini</p>
            <p className="mt-0.5 text-xs text-violet-200/80">{progressMessages[progressIndex]}</p>
            <p className="mt-1 text-xs text-violet-200/70">
              This usually takes 10–30 seconds. Keep this tab open; you will land in Review Studio
              when it is ready.
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/6 pt-4">
        <p className="text-xs text-slate-500">
          Produces a private review draft. Nothing is published until you approve it.
        </p>
        <button
          type="submit"
          data-testid="generate-submit"
          disabled={busy || exhausted}
          className="btn-glow btn-sheen inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition-all duration-200 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Sparkles className="size-4" aria-hidden />
          )}
          {busy ? `Generating ${questionCount || "…"} questions…` : "Generate test"}
        </button>
      </div>
    </form>
  );
}
