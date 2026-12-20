"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { AnswerValue, QuestionOption, QuestionType } from "@examforge/core";
import {
  AlertTriangle,
  Bookmark,
  Check,
  ChevronLeft,
  Clock,
  Loader2,
  Save,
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
  /** Signed URL for an extracted figure (resolved on the server). */
  imageUrl?: string;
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

function isRedirectError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT"),
  );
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
  const [marked, setMarked] = useState<Record<string, boolean>>({});
  const [integritySignalCount, setIntegritySignalCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [, startTransition] = useTransition();
  const submittedRef = useRef(false);
  const mountedRef = useRef(true);
  const confirmDialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const timersRef = useRef(new Map<string, number>());
  const pendingRef = useRef(new Map<string, { response: AnswerValue | null; version: number }>());
  const saveChainsRef = useRef(new Map<string, Promise<void>>());
  const versionRef = useRef(0);
  const submitRef = useRef<(automatic?: boolean) => void>(() => {});
  const loggedEventsRef = useRef(new Map<string, number>());
  const deadlineRef = useRef(Date.now() + initialRemainingSeconds * 1000);
  const storageKey = `examforge:attempt:${attemptId}`;
  const markedStorageKey = `examforge:attempt:${attemptId}:marked`;

  const clearLocalBackup = useCallback(() => {
    try {
      window.localStorage.removeItem(storageKey);
      window.localStorage.removeItem(markedStorageKey);
    } catch {
      // Ignore storage failures while leaving the results page.
    }
  }, [markedStorageKey, storageKey]);

  const persistLatest = useCallback(
    async (questionId: string) => {
      for (;;) {
        const pending = pendingRef.current.get(questionId);
        if (!pending) return;

        if (typeof navigator !== "undefined" && !navigator.onLine) {
          if (mountedRef.current) {
            setSaveState("error");
            setError(
              "You are offline. Your answers are backed up on this device and will sync when you reconnect.",
            );
          }
          return;
        }

        try {
          const result = await saveAnswerAction({
            attemptId,
            questionId,
            response: pending.response,
          });

          if (pendingRef.current.get(questionId)?.version === pending.version) {
            pendingRef.current.delete(questionId);
          }
          if (!mountedRef.current) return;

          if (result.expired) {
            setSaveState("error");
            setError("Time is up. Submitting your saved answers…");
            submitRef.current(true);
            return;
          }

          if (!result.ok) {
            if (pendingRef.current.get(questionId)?.version === pending.version) {
              pendingRef.current.delete(questionId);
            }
            setSaveState("error");
            setError(
              result.sectionClosed
                ? "That section closed before the answer was saved."
                : (result.error ?? "Could not save that answer."),
            );
            return;
          }

          setSaveState(pendingRef.current.size > 0 ? "saving" : "saved");
        } catch {
          if (mountedRef.current) {
            setSaveState("error");
            setError(
              "Could not save that answer. Your answer is backed up on this device; it will retry when the connection returns.",
            );
          }
          return;
        }
      }
    },
    [attemptId],
  );

  const queuePersist = useCallback(
    (questionId: string) => {
      const previous = saveChainsRef.current.get(questionId) ?? Promise.resolve();
      const next = previous.catch(() => undefined).then(() => persistLatest(questionId));
      saveChainsRef.current.set(questionId, next);
      void next.finally(() => {
        if (saveChainsRef.current.get(questionId) === next) {
          saveChainsRef.current.delete(questionId);
        }
      });
      return next;
    },
    [persistLatest],
  );

  const doSubmit = useCallback(
    (automatic = false) => {
      if (submittedRef.current) return;

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setConfirming(false);
        setError(
          automatic
            ? "Time is up, but you are offline. Your answers are backed up on this device — reconnect to submit for grading."
            : "You are offline. Your answers are backed up on this device — reconnect and submit again.",
        );
        return;
      }

      submittedRef.current = true;
      setSubmitting(true);
      setConfirming(false);
      setError(automatic ? "Time is up. Submitting your saved answers…" : null);

      for (const handle of timersRef.current.values()) window.clearTimeout(handle);
      timersRef.current.clear();

      startTransition(async () => {
        try {
          // Persist any debounced edits before grading, but never let a slow
          // save keep the attempt unlocked or the timer running.
          const pendingIds = Array.from(pendingRef.current.keys());
          if (pendingIds.length > 0) {
            await Promise.all(pendingIds.map((questionId) => queuePersist(questionId)));
          }
          await submitAttemptAction(attemptId);
          clearLocalBackup();
        } catch (cause) {
          if (isRedirectError(cause)) {
            clearLocalBackup();
            throw cause;
          }
          submittedRef.current = false;
          setSubmitting(false);
          setError(
            "Could not submit the attempt. Your answers are still backed up on this device — check your connection and try again.",
          );
        }
      });
    },
    [attemptId, clearLocalBackup, queuePersist, startTransition],
  );
  submitRef.current = doSubmit;

  useEffect(() => {
    const timers = timersRef.current;
    mountedRef.current = true;
    const timer = window.setInterval(() => {
      if (submittedRef.current) return;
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
    const updateStatus = () => setIsOnline(navigator.onLine);
    updateStatus();

    const onOnline = () => {
      setIsOnline(true);
      setError(null);
      for (const questionId of Array.from(pendingRef.current.keys())) {
        void queuePersist(questionId);
      }
      if (Date.now() >= deadlineRef.current && !submittedRef.current) {
        submitRef.current(true);
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      setError(
        "You are offline. Your answers are backed up on this device and will sync when you reconnect.",
      );
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [queuePersist]);

  useEffect(() => {
    if (!confirming || submitting) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = confirmDialogRef.current;
    const initialFocus =
      dialog?.querySelector<HTMLElement>("[data-autofocus]") ??
      dialog?.querySelector<HTMLElement>("button:not([disabled])");
    initialFocus?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setConfirming(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.tabIndex !== -1);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [confirming, submitting]);

  useEffect(() => {
    if (Object.keys(initialAnswers).length > 0) return;

    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { answers?: Record<string, AnswerValue> };
      if (!parsed.answers || Object.keys(parsed.answers).length === 0) return;

      setAnswers(parsed.answers as Record<string, AnswerValue | null>);
      for (const [questionId, response] of Object.entries(parsed.answers)) {
        pendingRef.current.set(questionId, { response, version: ++versionRef.current });
      }
      setSaveState("saving");
      for (const questionId of Object.keys(parsed.answers)) {
        void queuePersist(questionId);
      }
    } catch {
      // Ignore a corrupted local backup.
    }
  }, [attemptId, initialAnswers, queuePersist, storageKey]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(markedStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;

      const restored: Record<string, boolean> = {};
      for (const [questionId, value] of Object.entries(parsed)) {
        if (value === true) restored[questionId] = true;
      }
      setMarked(restored);
    } catch {
      // Ignore a corrupted local backup.
    }
  }, [markedStorageKey]);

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
  const markedCount = questions.filter((item) => marked[item.id]).length;
  const currentMarked = question ? Boolean(marked[question.id]) : false;
  const atLastQuestion = visibleIndex < 0 || visibleIndex >= sectionQuestions.length - 1;
  const locked = submitting;

  useEffect(() => {
    if (!sectionTiming || !activeSectionId) return;
    if (questions[current]?.sectionId === activeSectionId) return;
    const firstIndex = questions.findIndex((item) => item.sectionId === activeSectionId);
    if (firstIndex >= 0) setCurrent(firstIndex);
  }, [activeSectionId, current, questions, sectionTiming]);

  function scheduleSave(questionId: string) {
    const existing = timersRef.current.get(questionId);
    if (existing) window.clearTimeout(existing);
    setSaveState("saving");

    const handle = window.setTimeout(() => {
      timersRef.current.delete(questionId);
      void queuePersist(questionId);
    }, 550);

    timersRef.current.set(questionId, handle);
  }

  function setAnswer(questionId: string, response: AnswerValue | null) {
    if (submittedRef.current) return;

    const version = ++versionRef.current;
    pendingRef.current.set(questionId, { response, version });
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
    scheduleSave(questionId);
  }

  function toggleMulti(questionId: string, label: string) {
    if (submittedRef.current) return;
    const existing = answers[questionId];
    const currentLabels = Array.isArray(existing) ? existing : [];
    const next = currentLabels.includes(label)
      ? currentLabels.filter((item) => item !== label)
      : [...currentLabels, label];
    setAnswer(questionId, next);
  }

  function setMarkedFor(questionId: string, value: boolean) {
    if (submittedRef.current) return;
    setMarked((previous) => {
      const next = { ...previous };
      if (value) next[questionId] = true;
      else delete next[questionId];
      try {
        window.localStorage.setItem(markedStorageKey, JSON.stringify(next));
      } catch {
        // Review marks are a client convenience; ignore storage failures.
      }
      return next;
    });
  }

  function go(direction: -1 | 1) {
    if (submittedRef.current) return;
    const list = sectionTiming ? sectionQuestions : questions;
    const index = list.findIndex((item) => item.id === question?.id);
    const target = list[Math.min(list.length - 1, Math.max(0, index + direction))];
    if (!target) return;
    const targetIndex = questions.findIndex((item) => item.id === target.id);
    if (targetIndex >= 0) setCurrent(targetIndex);
  }

  function markForReviewAndNext() {
    if (!question || submittedRef.current) return;
    setMarkedFor(question.id, true);
    go(1);
  }

  async function saveAndNext() {
    if (!question || submittedRef.current) return;
    const handle = timersRef.current.get(question.id);
    if (handle) {
      window.clearTimeout(handle);
      timersRef.current.delete(question.id);
    }
    if (pendingRef.current.has(question.id)) {
      setSaveState("saving");
      await queuePersist(question.id);
    }
    if (!submittedRef.current) go(1);
  }

  return (
    <div className="min-h-screen">
      <span className="hidden" data-testid="integrity-signal-count">
        {integritySignalCount}
      </span>
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[var(--topbar-bg)] backdrop-blur">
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
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
              <span>
                {answeredCount}/{questions.length} answered
              </span>
              {markedCount > 0 ? (
                <>
                  <span aria-hidden>·</span>
                  <span className="text-violet-300">{markedCount} marked</span>
                </>
              ) : null}
              <span aria-hidden>·</span>
              <span
                className={cn(
                  "inline-flex items-center gap-1",
                  !isOnline
                    ? "text-amber-300"
                    : saveState === "error"
                      ? "text-red-300"
                      : "text-slate-500",
                )}
              >
                {!isOnline ? (
                  <>
                    <AlertTriangle className="size-3" /> Offline — device backup
                  </>
                ) : saveState === "saving" ? (
                  <>
                    <Loader2 className="size-3 animate-spin" /> Saving
                  </>
                ) : saveState === "saved" ? (
                  <>
                    <Check className="size-3 text-emerald-400" /> Saved
                  </>
                ) : saveState === "error" ? (
                  <>
                    <AlertTriangle className="size-3" /> Not saved — backup kept
                  </>
                ) : (
                  "Autosave on"
                )}
              </span>
              <span aria-hidden>·</span>
              <span
                data-testid="connection-status"
                className={cn(
                  "inline-flex items-center gap-1",
                  isOnline ? "text-slate-500" : "text-amber-300",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isOnline ? "bg-emerald-400" : "bg-amber-400",
                  )}
                  aria-hidden
                />
                {isOnline ? "Online" : "Offline"}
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
              disabled={locked}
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

      {!isOnline ? (
        <div className="mx-auto mt-3 max-w-6xl px-4 sm:px-6">
          <p
            role="status"
            data-testid="offline-banner"
            className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200"
          >
            You are offline. Answers are saved in this browser and will sync automatically when your
            connection returns.
          </p>
        </div>
      ) : null}

      {error ? (
        <div className="mx-auto mt-3 max-w-6xl px-4 sm:px-6">
          <div
            role="alert"
            className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-200"
          >
            {error}
          </div>
        </div>
      ) : null}

      <main
        id="main-content"
        className="mx-auto grid max-w-6xl gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_240px]"
      >
        <div>
          {question ? (
            <section className="card-surface rounded-xl p-5 sm:p-6" data-testid="runner-question">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-md bg-white/5 px-2 py-0.5 font-semibold text-slate-300">
                    Question {questionNumber} of {questionTotal}
                  </span>
                  {section && sections.length > 1 ? <span>{section.title}</span> : null}
                  {question.topic ? <span>· {question.topic}</span> : null}
                  {currentMarked ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-violet-400/30 bg-violet-400/10 px-2 py-0.5 text-violet-200">
                      <Bookmark className="size-3 fill-current" /> Marked for review
                    </span>
                  ) : null}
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

              {question.imageUrl ? (
                <div className="mt-4 rounded-lg border border-white/10 bg-black/20 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={question.imageUrl}
                    alt={`Figure for question ${current + 1}`}
                    className="max-h-96 w-auto rounded border border-white/10 bg-white object-contain"
                  />
                </div>
              ) : null}

              <div className="mt-5 space-y-2">
                {question.type === "single_choice" || question.type === "true_false"
                  ? (question.options ?? []).map((option, index) => {
                      const selected = answers[question.id] === option.label;
                      return (
                        <button
                          key={`${option.label}-${index}`}
                          type="button"
                          onClick={() => setAnswer(question.id, option.label)}
                          disabled={locked}
                          data-testid={`answer-option-${current}-${index}`}
                          aria-pressed={selected}
                          className={cn(
                            "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-60",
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
                          disabled={locked}
                          data-testid={`answer-option-${current}-${index}`}
                          aria-pressed={selected}
                          className={cn(
                            "flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-60",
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
                      disabled={locked}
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
                      disabled={locked}
                      value={typeof currentAnswer === "string" ? currentAnswer : ""}
                      onChange={(event) => setAnswer(question.id, event.target.value)}
                      className="mt-1"
                      placeholder="Type your answer"
                    />
                  </div>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/6 pt-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAnswer(question.id, null)}
                    disabled={locked || !isAnswered(currentAnswer)}
                    data-testid="clear-response"
                    className="inline-flex items-center gap-1 text-xs text-slate-500 transition hover:text-slate-300 disabled:opacity-40"
                  >
                    <X className="size-3" /> Clear response
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarkedFor(question.id, !currentMarked)}
                    disabled={locked}
                    aria-pressed={currentMarked}
                    data-testid="toggle-mark"
                    className={cn(
                      "inline-flex items-center gap-1 text-xs transition disabled:opacity-40",
                      currentMarked
                        ? "text-violet-300 hover:text-violet-200"
                        : "text-slate-500 hover:text-slate-300",
                    )}
                  >
                    <Bookmark className={cn("size-3", currentMarked && "fill-current")} />
                    {currentMarked ? "Marked for review" : "Mark for review"}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    disabled={locked || visibleIndex <= 0}
                    data-testid="previous-question"
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5 disabled:opacity-40"
                  >
                    <ChevronLeft className="size-4" /> Previous
                  </button>
                  <button
                    type="button"
                    onClick={markForReviewAndNext}
                    disabled={locked || atLastQuestion}
                    data-testid="mark-review-next"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-violet-400/30 bg-violet-400/10 px-3 text-sm text-violet-200 transition hover:bg-violet-400/20 disabled:opacity-40"
                  >
                    <Bookmark className="size-4" /> Mark for Review &amp; Next
                  </button>
                  <button
                    type="button"
                    onClick={() => void saveAndNext()}
                    disabled={locked || atLastQuestion}
                    data-testid="save-next"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/20 disabled:opacity-40"
                  >
                    <Save className="size-4" /> Save &amp; Next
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
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                {sectionTiming ? "Section palette" : "Question palette"}
              </h2>
              <div className="text-right text-[11px] text-slate-500">
                <p>{sectionTiming ? sectionAnsweredCount : answeredCount} answered</p>
                {markedCount > 0 ? <p className="text-violet-300">{markedCount} marked</p> : null}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-6 gap-1.5 lg:grid-cols-5">
              {sectionQuestions.map((item) => {
                const answered = isAnswered(answers[item.id]);
                const isMarked = Boolean(marked[item.id]);
                const index = questions.findIndex((questionItem) => questionItem.id === item.id);
                if (index < 0) return null;
                const isCurrent = index === current;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrent(index)}
                    disabled={locked}
                    data-testid={`palette-${index}`}
                    data-answered={answered ? "true" : "false"}
                    data-marked={isMarked ? "true" : "false"}
                    className={cn(
                      "relative grid size-8 place-items-center rounded-md border text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-60",
                      isMarked
                        ? "border-violet-400/70 bg-violet-500/20 text-violet-50"
                        : answered
                          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                          : "border-white/10 bg-black/20 text-slate-400 hover:border-white/25",
                      isCurrent &&
                        "ring-2 ring-sky-300 ring-offset-1 ring-offset-[var(--surface-raised)]",
                    )}
                    aria-label={`Go to question ${index + 1}${answered ? ", answered" : ", not answered"}${isMarked ? ", marked for review" : ""}${isCurrent ? ", current" : ""}`}
                  >
                    {index + 1}
                    {isMarked && answered ? (
                      <span
                        className="absolute -top-1 -right-1 size-2 rounded-full bg-emerald-400 ring-1 ring-[var(--surface-raised)]"
                        aria-hidden
                      />
                    ) : null}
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
              <p className="flex items-center gap-2">
                <span className="size-2 rounded-sm bg-violet-500/70" /> Marked for review
              </p>
              <p className="flex items-center gap-2">
                <span className="relative size-2 rounded-sm bg-violet-500/70">
                  <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-emerald-400" />
                </span>{" "}
                Answered &amp; marked
              </p>
              <p className="pt-1 text-[11px] leading-relaxed text-slate-600">
                Tab switches and copy/paste are logged for the test owner.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={locked}
              className="mt-4 w-full rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-400/20 disabled:opacity-50"
            >
              Review and submit
            </button>
          </aside>
        ) : null}
      </main>

      {confirming && !locked ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[var(--overlay-bg)] p-4 backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirming(false);
          }}
        >
          <div
            ref={confirmDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-dialog-title"
            aria-describedby="submit-dialog-description"
            tabIndex={-1}
            data-testid="submit-dialog"
            className="w-full max-w-sm rounded-xl border border-white/10 bg-[var(--surface-raised)] p-5 shadow-2xl outline-none"
          >
            <div className="flex items-start justify-between">
              <h2 id="submit-dialog-title" className="text-base font-semibold text-slate-100">
                Submit this attempt?
              </h2>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="rounded p-1 text-slate-500 hover:bg-white/5 hover:text-white"
                aria-label="Cancel submit"
              >
                <X className="size-4" />
              </button>
            </div>
            <div id="submit-dialog-description">
              <p className="mt-2 text-sm text-slate-400">
                {answeredCount} answered · {unanswered} unanswered
                {markedCount > 0 ? ` · ${markedCount} marked for review` : ""}.
              </p>
              {unanswered > 0 || markedCount > 0 ? (
                <p className="mt-2 text-xs text-amber-300">
                  {unanswered > 0 ? "Unanswered questions score zero. " : ""}
                  {markedCount > 0 ? "Marked questions are submitted like any other answer. " : ""}
                  The timer stops immediately and you cannot change answers after submitting.
                </p>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  The timer stops immediately and you cannot change answers after submitting.
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={locked}
                data-autofocus
                className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
              >
                Keep working
              </button>
              <button
                type="button"
                onClick={() => doSubmit(false)}
                disabled={locked}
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

      {locked ? (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-[var(--overlay-bg)] p-4 backdrop-blur-sm"
          role="status"
          aria-live="assertive"
          data-testid="submit-lock-overlay"
        >
          <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-xl border border-emerald-400/25 bg-[var(--surface-raised)] p-6 text-center shadow-2xl">
            <Loader2 className="size-6 animate-spin text-emerald-300" aria-hidden />
            <p className="text-base font-semibold text-slate-100">Submitting your attempt…</p>
            <p className="text-sm text-slate-400">
              The timer is stopped and your answers are locked. Calculating your score.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
