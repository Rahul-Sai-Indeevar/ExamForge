"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { AnswerValue, QuestionOption, QuestionType } from "@examforge/core";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Send,
  X,
} from "lucide-react";
import { cn } from "@examforge/ui";
import { Input } from "@/components/ui/form";
import {
  logAttemptEventAction,
  saveAnswerAction,
  submitAttemptAction,
} from "@/lib/attempts/actions";

export interface RunnerQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: QuestionOption[];
  marks: number;
  negativeMarks?: number;
  sectionId?: string;
  topic?: string;
}

export interface RunnerSection {
  id: string;
  title: string;
  instructions?: string;
}

export interface RunnerSectionWindow {
  sectionId: string;
  startOffsetSeconds: number;
  endOffsetSeconds: number;
}

interface ExamRunnerProps {
  attemptId: string;
  title: string;
  questions: RunnerQuestion[];
  sections: RunnerSection[];
  initialAnswers: Record<string, AnswerValue>;
  initialRemainingSeconds: number;
  initialElapsedSeconds?: number;
  sectionWindows?: RunnerSectionWindow[];
  showTimer: boolean;
  allowReview: boolean;
}

type SaveState = "idle" | "saving" | "saved" | "error";

function isAnswered(value: AnswerValue | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function rethrowIfRedirect(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  ) {
    throw error;
  }
}

export function ExamRunner({
  attemptId,
  title,
  questions,
  sections,
  initialAnswers,
  initialRemainingSeconds,
  initialElapsedSeconds = 0,
  sectionWindows,
  showTimer,
  allowReview,
}: ExamRunnerProps) {
  const [answers, setAnswers] = useState<Record<string, AnswerValue | null>>(
    initialAnswers as Record<string, AnswerValue | null>,
  );
  const [current, setCurrent] = useState(0);
  const [remaining, setRemaining] = useState(initialRemainingSeconds);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [integritySignalCount, setIntegritySignalCount] = useState(0);
  const [, startTransition] = useTransition();
  const submittedRef = useRef(false);
  const mountedRef = useRef(true);
  const timersRef = useRef(new Map<string, number>());
  const loggedEventsRef = useRef(new Map<string, number>());
  const deadlineRef = useRef(Date.now() + initialRemainingSeconds * 1000);
  const storageKey = `examforge:attempt:${attemptId}`;

  const doSubmit = useCallback(
    (automatic = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setConfirming(false);
      setError(automatic ? "Time is up. Submitting your saved answers…" : null);
      window.localStorage.removeItem(`examforge:attempt:${attemptId}`);

      startTransition(async () => {
        try {
          await submitAttemptAction(attemptId);
        } catch (cause) {
          rethrowIfRedirect(cause);
          submittedRef.current = false;
          setSubmitting(false);
          setError("Could not submit the attempt. Check your connection and try again.");
        }
      });
    },
    [attemptId, startTransition],
  );

  useEffect(() => {
    const timers = timersRef.current;
    mountedRef.current = true;
    const timer = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setRemaining(next);
    }, 1000);

    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      for (const handle of timers.values()) window.clearTimeout(handle);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (remaining > 0 || submittedRef.current) return;
    doSubmit(true);
  }, [remaining, doSubmit]);

  useEffect(() => {
    const throttleMs = 4_000;

    function log(type: "tab_hidden" | "window_blur" | "paste" | "copy") {
      if (submittedRef.current) return;
      const now = Date.now();
      const last = loggedEventsRef.current.get(type) ?? 0;
      if (now - last < throttleMs) return;
      loggedEventsRef.current.set(type, now);
      void logAttemptEventAction({
        attemptId,
        type,
        payload: { at: new Date(now).toISOString() },
      })
        .then(() => {
          if (mountedRef.current) {
            setIntegritySignalCount((count) => count + 1);
          }
        })
        .catch(() => {
          // Integrity signals are advisory; a failed log must never block the exam.
        });
    }

    const onVisibility = () => {
      if (document.visibilityState === "hidden") log("tab_hidden");
    };
    const onBlur = () => log("window_blur");
    const onPaste = () => log("paste");
    const onCopy = () => log("copy");

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("paste", onPaste);
    document.addEventListener("copy", onCopy);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("copy", onCopy);
    };
  }, [attemptId]);

  useEffect(() => {
    if (Object.keys(initialAnswers).length > 0) return;

    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { answers?: Record<string, AnswerValue> };
      if (!parsed.answers || Object.keys(parsed.answers).length === 0) return;

      setAnswers(parsed.answers as Record<string, AnswerValue | null>);
      setSaveState("saving");
      void Promise.all(
        Object.entries(parsed.answers).map(([questionId, response]) =>
          saveAnswerAction({ attemptId, questionId, response }),
        ),
      )
        .then(() => setSaveState("saved"))
        .catch(() => setSaveState("error"));
    } catch {
      // Ignore a corrupted local backup.
    }
  }, [attemptId, initialAnswers, storageKey]);

  const elapsed = initialElapsedSeconds + Math.max(0, initialRemainingSeconds - remaining);
  const sectionTiming = Boolean(sectionWindows && sectionWindows.length > 0);
  const firstWindow = sectionWindows?.[0];
  const activeWindow = sectionTiming
    ? (sectionWindows?.find(
        (window) => elapsed >= window.startOffsetSeconds && elapsed < window.endOffsetSeconds,
      ) ?? (firstWindow && elapsed < firstWindow.startOffsetSeconds ? firstWindow : null))
    : null;
  const activeSectionId = activeWindow?.sectionId ?? null;
  const sectionQuestions = sectionTiming
    ? questions.filter((item) => item.sectionId === activeSectionId)
    : questions;
  const currentQuestion = questions[current];
  const question =
    sectionTiming && activeSectionId && currentQuestion?.sectionId !== activeSectionId
      ? (sectionQuestions[0] ?? currentQuestion)
      : currentQuestion;
  const currentAnswer = question ? answers[question.id] : null;
  const answeredCount = questions.filter((item) => isAnswered(answers[item.id])).length;
  const unanswered = questions.length - answeredCount;
  const section = sections.find((item) => item.id === question?.sectionId);
  const activeSection = sections.find((item) => item.id === activeSectionId);
  const sectionRemaining = activeWindow
    ? Math.max(0, activeWindow.endOffsetSeconds - elapsed)
    : null;
  const sectionAnsweredCount = sectionQuestions.filter((item) =>
    isAnswered(answers[item.id]),
  ).length;
  const visibleIndex = sectionQuestions.findIndex((item) => item.id === question?.id);
  const questionNumber = sectionTiming ? visibleIndex + 1 : current + 1;
  const questionTotal = sectionTiming ? sectionQuestions.length : questions.length;

  useEffect(() => {
    if (!sectionTiming || !activeSectionId) return;
    if (questions[current]?.sectionId === activeSectionId) return;
    const firstIndex = questions.findIndex((item) => item.sectionId === activeSectionId);
    if (firstIndex >= 0) setCurrent(firstIndex);
  }, [activeSectionId, current, questions, sectionTiming]);

  function scheduleSave(questionId: string, response: AnswerValue | null) {
    const existing = timersRef.current.get(questionId);
    if (existing) window.clearTimeout(existing);
    setSaveState("saving");

    const handle = window.setTimeout(async () => {
      timersRef.current.delete(questionId);
      try {
        const result = await saveAnswerAction({ attemptId, questionId, response });
        if (!mountedRef.current) return;

        if (result.expired) {
          setSaveState("error");
          setError("Time is up. Submitting your saved answers…");
          doSubmit(true);
          return;
        }

        if (!result.ok) {
          setSaveState("error");
          setError(
            result.sectionClosed
              ? "That section closed before the answer was saved."
              : (result.error ?? "Could not save that answer."),
          );
          return;
        }

        setSaveState("saved");
      } catch {
        if (mountedRef.current) {
          setSaveState("error");
          setError("Could not save that answer. Check your connection.");
        }
      }
    }, 550);

    timersRef.current.set(questionId, handle);
  }

  function setAnswer(questionId: string, response: AnswerValue | null) {
    setAnswers((previous) => {
      const next = { ...previous, [questionId]: response };
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({ answers: next, updatedAt: new Date().toISOString() }),
        );
      } catch {
        // Storage can be unavailable in private mode; the server copy still saves.
      }
      return next;
    });

    setError(null);
    scheduleSave(questionId, response);
  }

  function toggleMulti(questionId: string, label: string) {
    const existing = answers[questionId];
    const currentLabels = Array.isArray(existing) ? existing : [];
    const next = currentLabels.includes(label)
      ? currentLabels.filter((item) => item !== label)
      : [...currentLabels, label];
    setAnswer(questionId, next);
  }

  function go(direction: -1 | 1) {
    const list = sectionTiming ? sectionQuestions : questions;
    const index = list.findIndex((item) => item.id === question?.id);
    const target = list[Math.min(list.length - 1, Math.max(0, index + direction))];
    if (!target) return;
    const targetIndex = questions.findIndex((item) => item.id === target.id);
    if (targetIndex >= 0) setCurrent(targetIndex);
  }

  return (
    <div className="min-h-screen">
      <span className="hidden" data-testid="integrity-signal-count">
        {integritySignalCount}
      </span>
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#05080c]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-100">{title}</p>
            {showTimer && activeSection && sectionRemaining !== null ? (
              <p
                className={cn(
                  "mt-0.5 text-[11px]",
                  sectionRemaining <= 60 ? "text-red-300" : "text-emerald-300/80",
                )}
                aria-live="polite"
              >
                {activeSection.title} · {formatClock(Math.ceil(sectionRemaining))} left in section
              </p>
            ) : null}
            <p className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
              <span>
                {answeredCount}/{questions.length} answered
              </span>
              <span aria-hidden>·</span>
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  saveState === "error" ? "text-red-300" : "text-slate-500",
                )}
              >
                {saveState === "saving" ? (
                  <>
                    <Loader2 className="size-3 animate-spin" /> Saving
                  </>
                ) : saveState === "saved" ? (
                  <>
                    <Check className="size-3 text-emerald-400" /> Saved
                  </>
                ) : saveState === "error" ? (
                  <>
                    <AlertTriangle className="size-3" /> Not saved
                  </>
                ) : (
                  "Autosave on"
                )}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            {showTimer ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm tabular-nums",
                  remaining <= 300
                    ? "border-red-400/40 bg-red-400/10 text-red-200"
                    : "border-white/10 bg-white/5 text-slate-100",
                )}
                aria-live="polite"
              >
                <Clock className="size-4" /> {formatClock(remaining)}
              </span>
            ) : null}

            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={submitting}
              data-testid="submit-attempt"
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
              Submit
            </button>
          </div>
        </div>
      </header>

      {error ? (
        <div className="mx-auto mt-3 max-w-6xl px-4 sm:px-6">
          <div className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            {error}
          </div>
        </div>
      ) : null}

      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_240px]">
        <div>
          {question ? (
            <section className="card-surface rounded-xl p-5 sm:p-6" data-testid="runner-question">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-md bg-white/5 px-2 py-0.5 font-semibold text-slate-300">
                    Question {questionNumber} of {questionTotal}
                  </span>
                  {section && sections.length > 1 ? <span>{section.title}</span> : null}
                  {question.topic ? <span>· {question.topic}</span> : null}
                </div>
                <span className="rounded-md border border-white/10 px-2 py-0.5 text-xs text-slate-400">
                  +{question.marks} {question.marks === 1 ? "mark" : "marks"}
                  {question.negativeMarks ? ` · −${question.negativeMarks} wrong` : ""}
                </span>
              </div>

              {sectionTiming && activeSection?.instructions ? (
                <p className="mt-3 rounded-lg border border-white/8 bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-slate-400">
                  {activeSection.instructions}
                </p>
              ) : null}

              <p className="mt-4 text-base leading-relaxed whitespace-pre-wrap text-slate-100">
                {question.prompt}
              </p>

              <div className="mt-5 space-y-2">
                {question.type === "single_choice" || question.type === "true_false"
                  ? (question.options ?? []).map((option, index) => {
                      const selected = answers[question.id] === option.label;
                      return (
                        <button
                          key={`${option.label}-${index}`}
                          type="button"
                          onClick={() => setAnswer(question.id, option.label)}
                          data-testid={`answer-option-${current}-${index}`}
                          aria-pressed={selected}
                          className={cn(
                            "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition",
                            selected
                              ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-50"
                              : "border-white/10 bg-black/20 text-slate-300 hover:border-white/25 hover:bg-white/5",
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold",
                              selected
                                ? "border-emerald-400 bg-emerald-400 text-emerald-950"
                                : "border-white/20 text-slate-400",
                            )}
                          >
                            {selected ? <Check className="size-3" /> : option.label}
                          </span>
                          <span className="whitespace-pre-wrap">
                            {option.text || "(empty option)"}
                          </span>
                        </button>
                      );
                    })
                  : null}

                {question.type === "multi_choice"
                  ? (question.options ?? []).map((option, index) => {
                      const selected =
                        Array.isArray(answers[question.id]) &&
                        (answers[question.id] as string[]).includes(option.label);
                      return (
                        <button
                          key={`${option.label}-${index}`}
                          type="button"
                          onClick={() => toggleMulti(question.id, option.label)}
                          data-testid={`answer-option-${current}-${index}`}
                          aria-pressed={selected}
                          className={cn(
                            "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition",
                            selected
                              ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-50"
                              : "border-white/10 bg-black/20 text-slate-300 hover:border-white/25 hover:bg-white/5",
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 grid size-5 shrink-0 place-items-center rounded border text-[10px] font-bold",
                              selected
                                ? "border-emerald-400 bg-emerald-400 text-emerald-950"
                                : "border-white/20 text-slate-400",
                            )}
                          >
                            {selected ? <Check className="size-3" /> : option.label}
                          </span>
                          <span className="whitespace-pre-wrap">
                            {option.text || "(empty option)"}
                          </span>
                        </button>
                      );
                    })
                  : null}

                {question.type === "numeric" ? (
                  <div className="max-w-xs">
                    <label htmlFor={`answer-${question.id}`} className="text-xs text-slate-400">
                      Your answer
                    </label>
                    <Input
                      id={`answer-${question.id}`}
                      data-testid={`numeric-answer-${current}`}
                      type="number"
                      step="any"
                      value={typeof currentAnswer === "number" ? currentAnswer : ""}
                      onChange={(event) =>
                        setAnswer(
                          question.id,
                          event.target.value === "" ? null : Number(event.target.value),
                        )
                      }
                      className="mt-1"
                      placeholder="Enter a number"
                    />
                  </div>
                ) : null}

                {question.type === "short_answer" ? (
                  <div>
                    <label htmlFor={`answer-${question.id}`} className="text-xs text-slate-400">
                      Your answer
                    </label>
                    <Input
                      id={`answer-${question.id}`}
                      data-testid={`short-answer-${current}`}
                      value={typeof currentAnswer === "string" ? currentAnswer : ""}
                      onChange={(event) => setAnswer(question.id, event.target.value)}
                      className="mt-1"
                      placeholder="Type your answer"
                    />
                  </div>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-3">
                <button
                  type="button"
                  onClick={() => setAnswer(question.id, null)}
                  className="text-xs text-slate-500 transition hover:text-slate-300"
                >
                  Clear response
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    disabled={visibleIndex <= 0}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5 disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" /> Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    disabled={visibleIndex < 0 || visibleIndex >= sectionQuestions.length - 1}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5 disabled:opacity-40"
                  >
                    Next <ChevronRight className="size-4" />
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <p className="text-sm text-slate-400">This attempt has no questions.</p>
          )}
        </div>

        {allowReview ? (
          <aside className="card-surface h-fit rounded-xl p-4 lg:sticky lg:top-24">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                {sectionTiming ? "Section palette" : "Question palette"}
              </h2>
              <span className="text-[11px] text-slate-500">
                {sectionTiming ? sectionAnsweredCount : answeredCount} answered
              </span>
            </div>
            <div className="mt-3 grid grid-cols-6 gap-1.5 lg:grid-cols-5">
              {sectionQuestions.map((item) => {
                const answered = isAnswered(answers[item.id]);
                const index = questions.findIndex((questionItem) => questionItem.id === item.id);
                if (index < 0) return null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrent(index)}
                    data-testid={`palette-${index}`}
                    className={cn(
                      "grid size-8 place-items-center rounded-md border text-xs font-medium transition",
                      index === current
                        ? "border-emerald-400 bg-emerald-400/20 text-emerald-100"
                        : answered
                          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                          : "border-white/10 bg-black/20 text-slate-400 hover:border-white/25",
                    )}
                    aria-label={`Go to question ${index + 1}${answered ? ", answered" : ""}`}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 space-y-1 border-t border-white/6 pt-3 text-[11px] text-slate-500">
              <p className="flex items-center gap-2">
                <span className="size-2 rounded-sm bg-emerald-400/60" /> Answered
              </p>
              <p className="flex items-center gap-2">
                <span className="size-2 rounded-sm border border-white/20" /> Not answered
              </p>
              <p className="pt-1 text-[11px] leading-relaxed text-slate-600">
                Tab switches and copy/paste are logged for the test owner.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="mt-4 w-full rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-400/20"
            >
              Review and submit
            </button>
          </aside>
        ) : null}
      </main>

      {confirming ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#0a1017] p-5 shadow-2xl">
            <div className="flex items-start justify-between">
              <h2 className="text-base font-semibold text-slate-100">Submit this attempt?</h2>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded p-1 text-slate-500 hover:bg-white/5 hover:text-white"
                aria-label="Cancel submit"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-400">
              {answeredCount} answered · {unanswered} unanswered.
            </p>
            {unanswered > 0 ? (
              <p className="mt-2 text-xs text-amber-300">
                Unanswered questions score zero. You cannot change answers after submitting.
              </p>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                You cannot change answers after submitting.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5"
              >
                Keep working
              </button>
              <button
                type="button"
                onClick={() => doSubmit(false)}
                disabled={submitting}
                data-testid="confirm-submit"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                Submit now
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
