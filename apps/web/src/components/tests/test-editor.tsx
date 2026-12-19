"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  evaluateReviewGate,
  type AiGenerationMetadata,
  type IngestionMetadata,
} from "@examforge/core";
import { AiGeneratedBadge } from "@/components/ai-generated-badge";
import type { ActionResult, EditorQuestion, EditorTestInput } from "@/lib/test-schema";
import { createDefaultQuestion, newKey } from "@/lib/test-defaults";
import { publishTestAction, saveDraftAction } from "@/lib/tests/actions";
import { Badge, Checkbox, Field, Input, Select, statusTone, Textarea } from "@/components/ui/form";
import { SettingsPanel } from "./settings-panel";
import { QuestionEditor } from "./question-editor";

export interface TestEditorMeta {
  slug: string;
  status: string;
  draftVersion: number | null;
  publishedVersion: number | null;
  importWarnings: string[];
  importMeta: IngestionMetadata | null;
  aiGenerated: boolean;
  aiMetadata: AiGenerationMetadata | null;
  assetUrls: Record<string, string>;
  imported: boolean;
}

function isAnswerMissing(question: EditorQuestion): boolean {
  if (question.type === "single_choice" || question.type === "true_false") {
    return typeof question.correctAnswer !== "string" || question.correctAnswer.length === 0;
  }
  if (question.type === "multi_choice") {
    return !Array.isArray(question.correctAnswer) || question.correctAnswer.length === 0;
  }
  if (question.type === "numeric") {
    return typeof question.correctAnswer !== "number" || !Number.isFinite(question.correctAnswer);
  }
  return typeof question.correctAnswer !== "string" || question.correctAnswer.trim().length === 0;
}

interface TestEditorProps {
  testId: string;
  initial: EditorTestInput;
  meta: TestEditorMeta;
}

type BusyState = "saving" | "publishing" | null;

export function TestEditor({ testId, initial, meta }: TestEditorProps) {
  const router = useRouter();
  const [value, setValue] = useState<EditorTestInput>(initial);
  const [tagsText, setTagsText] = useState(initial.tags.join(", "));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<BusyState>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [showWarnings, setShowWarnings] = useState(true);
  const savingRef = useRef(false);

  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function updateTest(patch: Partial<EditorTestInput>) {
    setValue((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  }

  function updateQuestion(index: number, patch: Partial<EditorQuestion>) {
    setValue((prev) => ({
      ...prev,
      questions: prev.questions.map((question, current) =>
        current === index ? { ...question, ...patch } : question,
      ),
    }));
    setDirty(true);
  }

  function handleQuestionChange(index: number, patch: Partial<EditorQuestion>) {
    // Editing or confirming a question clears its parser confidence, which
    // releases the publish gate for that question.
    const touchesContent =
      patch.confidence === null ||
      Object.keys(patch).some((key) =>
        [
          "type",
          "prompt",
          "options",
          "correctAnswer",
          "explanation",
          "topic",
          "difficulty",
          "marks",
          "negativeMarks",
          "imageUrl",
        ].includes(key),
      );
    updateQuestion(index, touchesContent ? { ...patch, confidence: null } : patch);
  }

  function jumpToQuestion(index: number) {
    document.getElementById(`question-card-${index}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  function updateSection(index: number, patch: Partial<EditorTestInput["sections"][number]>) {
    setValue((prev) => ({
      ...prev,
      sections: prev.sections.map((section, current) =>
        current === index ? { ...section, ...patch } : section,
      ),
    }));
    setDirty(true);
  }

  function addSection() {
    if (value.sections.length >= 20) return;
    const key = newKey();
    setValue((prev) => ({
      ...prev,
      sectionsEnabled: true,
      sections: [
        ...prev.sections,
        {
          key,
          title: `Section ${prev.sections.length + 1}`,
          instructions: "",
          durationMinutes: null,
        },
      ],
    }));
    setDirty(true);
  }

  function removeSection(index: number) {
    const section = value.sections[index];
    if (!section || value.sections.length <= 1) return;

    const questionCount = value.questions.filter(
      (question) => question.sectionKey === section.key,
    ).length;
    if (questionCount > 0) {
      window.alert("Move or delete this section's questions before removing the section.");
      return;
    }

    if (!window.confirm(`Remove "${section.title}"?`)) return;

    setValue((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, current) => current !== index),
    }));
    setDirty(true);
  }

  function addQuestion(sectionKey: string) {
    if (value.questions.length >= 200) return;
    setValue((prev) => ({
      ...prev,
      questions: [...prev.questions, createDefaultQuestion(sectionKey)],
    }));
    setDirty(true);
  }

  function duplicateQuestion(index: number) {
    const question = value.questions[index];
    if (!question) return;

    setValue((prev) => {
      const source = prev.questions[index];
      if (!source) return prev;
      const copy: EditorQuestion = {
        ...source,
        key: newKey(),
        options: source.options.map((option) => ({ ...option })),
        correctAnswer: Array.isArray(source.correctAnswer)
          ? [...source.correctAnswer]
          : source.correctAnswer,
        sourcePage: null,
        confidence: null,
      };
      const questions = [...prev.questions];
      questions.splice(index + 1, 0, copy);
      return { ...prev, questions };
    });
    setDirty(true);
  }

  function deleteQuestion(index: number) {
    if (!window.confirm("Delete this question?")) return;
    setValue((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, current) => current !== index),
    }));
    setDirty(true);
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    setValue((prev) => {
      const question = prev.questions[index];
      if (!question) return prev;

      let target = -1;
      for (
        let current = index + direction;
        current >= 0 && current < prev.questions.length;
        current += direction
      ) {
        if (prev.questions[current]?.sectionKey === question.sectionKey) {
          target = current;
          break;
        }
      }

      if (target < 0) return prev;

      const questions = [...prev.questions];
      const a = questions[index];
      const b = questions[target];
      if (!a || !b) return prev;
      questions[index] = b;
      questions[target] = a;
      return { ...prev, questions };
    });
    setDirty(true);
  }

  function hasSectionNeighbour(index: number, direction: -1 | 1) {
    const question = value.questions[index];
    if (!question) return false;
    for (
      let current = index + direction;
      current >= 0 && current < value.questions.length;
      current += direction
    ) {
      if (value.questions[current]?.sectionKey === question.sectionKey) return true;
    }
    return false;
  }

  function payload(): EditorTestInput {
    const tags = tagsText
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 10);

    return { ...value, tags };
  }

  async function save(publish: boolean) {
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(publish ? "publishing" : "saving");
    setError(null);
    setFieldErrors({});

    try {
      const result: ActionResult = publish
        ? await publishTestAction(testId, payload())
        : await saveDraftAction(testId, payload());

      if (!result.ok) {
        setError(result.error ?? "Could not save the test.");
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      setDirty(false);
      setSavedAt(new Date());

      if (publish) {
        setPublishOpen(false);
        window.location.assign(`/dashboard/tests/${testId}?published=1`);
      } else {
        router.refresh();
      }
    } catch (cause) {
      console.error(cause);
      setError("Something went wrong while saving. Please try again.");
    } finally {
      savingRef.current = false;
      setBusy(null);
    }
  }

  const errorList = Object.entries(fieldErrors).slice(0, 6);
  const busyLabel = busy === "publishing" ? "Publishing…" : busy === "saving" ? "Saving…" : null;
  const lowConfidence = evaluateReviewGate(value.questions).lowConfidence;
  const missingAnswers = value.questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => isAnswerMissing(question));
  const reviewIssueCount = lowConfidence.length + missingAnswers.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/dashboard/tests/${testId}`}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
          >
            <ArrowLeft className="size-3.5" /> Back to test
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
              Review Studio
            </h1>
            <Badge tone={statusTone(meta.status)}>{meta.status}</Badge>
            {meta.aiGenerated ? <AiGeneratedBadge /> : null}
            {meta.draftVersion ? <Badge tone="neutral">Draft v{meta.draftVersion}</Badge> : null}
            {meta.publishedVersion ? (
              <Badge tone="emerald">Live v{meta.publishedVersion}</Badge>
            ) : null}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Edit questions, set the answer key and marking, then publish an immutable version.
          </p>
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {meta.publishedVersion ? (
              <Link
                href={`/t/${meta.slug}`}
                target="_blank"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
              >
                <ExternalLink className="size-4" /> View
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => save(false)}
              disabled={busy !== null}
              data-testid="save-draft"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm font-semibold text-slate-100 transition hover:border-white/30 hover:bg-white/5 disabled:opacity-50"
            >
              {busy === "saving" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save draft
            </button>
            <button
              type="button"
              onClick={() => setPublishOpen(true)}
              disabled={busy !== null}
              data-testid="publish-test"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-50"
            >
              <Send className="size-4" /> Publish
            </button>
          </div>
          <p className="text-xs text-slate-500">
            {busyLabel ? (
              busyLabel
            ) : dirty ? (
              <span className="text-amber-300">Unsaved changes</span>
            ) : savedAt ? (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <CheckCircle2 className="size-3.5" /> Saved at {savedAt.toLocaleTimeString()}
              </span>
            ) : (
              "All changes saved"
            )}
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200"
        >
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" /> Fix these before continuing
          </p>
          <p className="mt-1">{error}</p>
          {errorList.length > 0 ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">
              {errorList.map(([path, message]) => (
                <li key={path}>
                  <span className="font-mono text-[11px] text-red-300">{path}</span> {message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {meta.aiGenerated ? (
        <div
          data-testid="ai-generated-notice"
          className="rounded-xl border border-violet-400/25 bg-violet-400/8 px-4 py-3 text-sm text-violet-100"
        >
          <p className="flex items-center gap-2 font-medium text-violet-100">
            <Sparkles className="size-4" aria-hidden /> AI-generated draft — review before
            publishing
          </p>
          <p className="mt-1 text-xs leading-relaxed text-violet-100/80">
            Questions, options, answer keys and explanations were generated with{" "}
            {meta.aiMetadata?.model ?? "Gemini"}
            {meta.aiMetadata?.topics ? ` from “${meta.aiMetadata.topics}”` : ""}. Model output can
            contain mistakes; check every item and edit anything that looks wrong. The AI-generated
            label stays visible after publishing.
          </p>
          {meta.aiMetadata ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="violet">
                {meta.aiMetadata.questionStyle === "mcq" ? "MCQ set" : "Mixed types"}
              </Badge>
              <Badge tone="neutral">{meta.aiMetadata.requestedDifficulty} target</Badge>
              <Badge tone="neutral">{meta.aiMetadata.questionCount} questions</Badge>
              <Badge tone="neutral">{meta.aiMetadata.durationMinutes} min</Badge>
              <Badge tone="neutral">{meta.aiMetadata.model}</Badge>
            </div>
          ) : null}
        </div>
      ) : null}

      {reviewIssueCount > 0 ? (
        <div
          data-testid="review-checklist"
          className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100"
        >
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4" /> Review checklist ({reviewIssueCount})
          </p>
          {missingAnswers.length > 0 ? (
            <div className="mt-2">
              <p className="text-xs text-amber-200/90">
                Answer key incomplete. Add answers before publishing:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {missingAnswers.slice(0, 16).map(({ index, question }) => (
                  <button
                    key={question.key}
                    type="button"
                    onClick={() => jumpToQuestion(index)}
                    className="rounded-md border border-amber-300/25 bg-black/20 px-2 py-1 text-xs text-amber-100 hover:border-amber-200/50"
                  >
                    Q{index + 1}
                  </button>
                ))}
                {missingAnswers.length > 16 ? (
                  <span className="px-1 py-1 text-xs">+{missingAnswers.length - 16} more</span>
                ) : null}
              </div>
            </div>
          ) : null}
          {lowConfidence.length > 0 ? (
            <div className="mt-2">
              <p className="text-xs text-amber-200/90">
                Low-confidence questions need review. Edit each one or click Mark reviewed:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {lowConfidence.slice(0, 16).map((finding) => (
                  <button
                    key={finding.key ?? finding.index}
                    type="button"
                    onClick={() => jumpToQuestion(finding.index)}
                    className="rounded-md border border-amber-300/25 bg-black/20 px-2 py-1 text-xs text-amber-100 hover:border-amber-200/50"
                  >
                    {finding.label} ({Math.round(finding.confidence * 100)}%)
                  </button>
                ))}
                {lowConfidence.length > 16 ? (
                  <span className="px-1 py-1 text-xs">+{lowConfidence.length - 16} more</span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {meta.imported && meta.importMeta ? (
        <div
          data-testid="import-summary"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-400/20 bg-sky-400/5 px-4 py-2.5 text-xs text-sky-100/90"
        >
          <span className="font-medium text-sky-200">Import summary</span>
          {meta.importMeta.mode ? (
            <Badge tone="sky">
              {meta.importMeta.mode === "mixed"
                ? "Typed + scanned"
                : meta.importMeta.mode === "scanned"
                  ? "Scanned / OCR"
                  : meta.importMeta.mode === "handwritten"
                    ? "Handwritten / vision"
                    : "Typed PDF"}
            </Badge>
          ) : null}
          {meta.importMeta.ocrProvider ? (
            <Badge tone="neutral">{meta.importMeta.ocrProvider}</Badge>
          ) : null}
          {meta.importMeta.twoColumnPages ? (
            <Badge tone="neutral">{meta.importMeta.twoColumnPages} two-column page(s)</Badge>
          ) : null}
          {meta.importMeta.tableCount ? (
            <Badge tone="neutral">{meta.importMeta.tableCount} table(s)</Badge>
          ) : null}
          {meta.importMeta.assetCount ? (
            <Badge tone="neutral">{meta.importMeta.assetCount} figure(s) attached</Badge>
          ) : null}
          {meta.importMeta.verification ? (
            <Badge tone={meta.importMeta.verification.discrepancies > 0 ? "amber" : "emerald"}>
              {meta.importMeta.verification.discrepancies > 0
                ? `Verifier flagged ${meta.importMeta.verification.discrepancies}`
                : `Verified by ${meta.importMeta.verification.model}`}
            </Badge>
          ) : null}
        </div>
      ) : null}

      {meta.imported && meta.importWarnings.length > 0 ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-medium">
              <AlertTriangle className="size-4" /> Parser warnings
            </p>
            <button
              type="button"
              onClick={() => setShowWarnings((current) => !current)}
              className="text-xs text-amber-200 hover:text-white"
            >
              {showWarnings ? "Hide" : "Show"}
            </button>
          </div>
          {showWarnings ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              {meta.importWarnings.slice(0, 12).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2 text-xs text-amber-200/80">
            Check highlighted questions, options and answer keys before publishing. Every imported
            question shows its parser confidence.
          </p>
        </div>
      ) : null}

      <section className="card-surface rounded-xl p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-100">Test details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="test-title" className="sm:col-span-2">
            <Input
              id="test-title"
              data-testid="test-title"
              value={value.title}
              onChange={(event) => updateTest({ title: event.target.value })}
              placeholder="e.g. CBSE Class 12 Physics — Sample Paper 2025"
            />
          </Field>

          <Field
            label="Description (optional)"
            htmlFor="test-description"
            className="sm:col-span-2"
          >
            <Textarea
              id="test-description"
              value={value.description ?? ""}
              onChange={(event) => updateTest({ description: event.target.value })}
              placeholder="What is this test for? Add context for students."
              className="min-h-16"
            />
          </Field>

          <Field label="Exam type" htmlFor="test-exam">
            <Input
              id="test-exam"
              value={value.examType ?? ""}
              onChange={(event) => updateTest({ examType: event.target.value })}
              placeholder="JEE, NEET, CBSE…"
            />
          </Field>

          <Field label="Subject" htmlFor="test-subject">
            <Input
              id="test-subject"
              value={value.subject ?? ""}
              onChange={(event) => updateTest({ subject: event.target.value })}
              placeholder="Physics, Chemistry, Maths…"
            />
          </Field>

          <Field label="Difficulty" htmlFor="test-difficulty">
            <Select
              id="test-difficulty"
              value={value.difficulty}
              onChange={(event) =>
                updateTest({ difficulty: event.target.value as EditorTestInput["difficulty"] })
              }
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
          </Field>

          <Field
            label="Visibility"
            htmlFor="test-visibility"
            hint={
              value.visibility === "private"
                ? "Only you can open this test."
                : value.visibility === "unlisted"
                  ? "Anyone with the link can open it, but it is not listed."
                  : "Discoverable in the public library, with search and leaderboards."
            }
          >
            <Select
              id="test-visibility"
              data-testid="test-visibility"
              value={value.visibility}
              onChange={(event) =>
                updateTest({ visibility: event.target.value as EditorTestInput["visibility"] })
              }
            >
              <option value="private">Private</option>
              <option value="unlisted">Unlisted</option>
              <option value="public">Public</option>
            </Select>
          </Field>

          <Field
            label="Tags"
            htmlFor="test-tags"
            className="sm:col-span-2"
            hint="Comma separated, up to 10. Used by library search and recommendations."
          >
            <Input
              id="test-tags"
              value={tagsText}
              onChange={(event) => setTagsText(event.target.value)}
              placeholder="kinematics, rotational motion, class 12"
            />
          </Field>

          {value.visibility !== "private" ? (
            <div className="sm:col-span-2">
              <Checkbox
                label="I have the right to share this content"
                description="Required for unlisted and public tests. Only publish papers you created or are allowed to distribute."
                checked={value.rightsAttested}
                data-testid="rights-attested"
                onChange={(event) => updateTest({ rightsAttested: event.target.checked })}
              />
            </div>
          ) : null}
        </div>
      </section>

      <SettingsPanel
        settings={value.settings}
        onChange={(patch) => updateTest({ settings: { ...value.settings, ...patch } })}
      />

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Sections and questions</h2>
            <p className="text-xs text-slate-500">
              {value.questions.length} question{value.questions.length === 1 ? "" : "s"} ·{" "}
              {value.questions.reduce((sum, question) => sum + question.marks, 0)} marks
            </p>
          </div>
          <button
            type="button"
            onClick={addSection}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 transition hover:border-white/30 hover:bg-white/5"
          >
            <Plus className="size-3.5" /> Add section
          </button>
        </div>

        {value.sections.map((section, sectionIndex) => {
          const entries = value.questions
            .map((question, index) => ({ question, index }))
            .filter(({ question }) => question.sectionKey === section.key);

          return (
            <section
              key={section.key}
              className="rounded-xl border border-white/8 bg-white/[0.02] p-3 sm:p-4"
            >
              <div className="flex flex-wrap items-center gap-2">
                <FileText className="size-4 shrink-0 text-emerald-300" aria-hidden />
                <Input
                  aria-label={`Section ${sectionIndex + 1} title`}
                  value={section.title}
                  onChange={(event) => updateSection(sectionIndex, { title: event.target.value })}
                  className="h-8 w-auto min-w-44 flex-1 border-transparent bg-transparent px-1 font-semibold focus:border-emerald-400/40"
                />
                <span className="text-xs text-slate-500">
                  {entries.length} question{entries.length === 1 ? "" : "s"} ·{" "}
                  {entries.reduce((sum, entry) => sum + entry.question.marks, 0)} marks
                </span>
                <Input
                  aria-label={`Section ${sectionIndex + 1} duration in minutes`}
                  type="number"
                  min={1}
                  max={600}
                  value={section.durationMinutes ?? ""}
                  onChange={(event) =>
                    updateSection(sectionIndex, {
                      durationMinutes:
                        event.target.value === "" ? null : Number(event.target.value),
                    })
                  }
                  placeholder="Duration"
                  className="h-8 w-24 text-xs"
                  title="Set a duration on every used section to enable section timers."
                />
                <button
                  type="button"
                  onClick={() => removeSection(sectionIndex)}
                  disabled={value.sections.length <= 1}
                  className="rounded p-1.5 text-slate-500 transition hover:bg-red-500/10 hover:text-red-300 disabled:opacity-25"
                  title="Remove section"
                  aria-label="Remove section"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>

              <Input
                aria-label={`Section ${sectionIndex + 1} instructions`}
                value={section.instructions ?? ""}
                onChange={(event) =>
                  updateSection(sectionIndex, { instructions: event.target.value })
                }
                placeholder="Section instructions (optional)"
                className="mt-2 h-8 border-transparent bg-transparent px-1 text-xs text-slate-400 focus:border-emerald-400/40"
              />

              <div className="mt-3 space-y-3">
                {entries.map(({ question, index }) => (
                  <QuestionEditor
                    key={question.key}
                    question={question}
                    index={index}
                    sections={value.sections}
                    onChange={(patch) => handleQuestionChange(index, patch)}
                    onDelete={() => deleteQuestion(index)}
                    onDuplicate={() => duplicateQuestion(index)}
                    onMove={(direction) => moveQuestion(index, direction)}
                    canMoveUp={hasSectionNeighbour(index, -1)}
                    canMoveDown={hasSectionNeighbour(index, 1)}
                    showSectionSelect={value.sections.length > 1}
                    imagePreviewUrl={
                      question.imageUrl ? meta.assetUrls[question.imageUrl] : undefined
                    }
                  />
                ))}

                {entries.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-white/10 px-3 py-6 text-center text-xs text-slate-500">
                    No questions in this section yet.
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => addQuestion(section.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs text-slate-300 transition hover:border-emerald-400/40 hover:text-emerald-200"
                >
                  <Plus className="size-3.5" /> Add question to {section.title || "section"}
                </button>
              </div>
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3">
        <p className="text-xs text-slate-500">
          Publishing freezes this version. You can create a new version later without changing past
          attempts.
        </p>
        <button
          type="button"
          onClick={() => setPublishOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
        >
          <Send className="size-4" /> Publish test
        </button>
      </div>

      {publishOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--overlay-bg)] p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[var(--surface-raised)] p-5 shadow-2xl">
            <div className="flex items-center gap-2">
              <Eye className="size-4 text-emerald-300" />
              <h2 className="text-base font-semibold text-slate-100">Publish this version?</h2>
            </div>
            <p className="mt-2 text-sm text-slate-400">
              {value.questions.length} question{value.questions.length === 1 ? "" : "s"} ·{" "}
              {value.settings.durationMinutes} minutes ·{" "}
              {value.questions.reduce((sum, question) => sum + question.marks, 0)} marks.
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Attempts will snapshot these questions so future edits never change past results. Make
              sure every answer key is correct.
            </p>
            {meta.publishedVersion ? (
              <p className="mt-2 text-xs text-amber-300">
                This will replace v{meta.publishedVersion} as the live version. Past attempts keep
                their own version.
              </p>
            ) : null}
            {value.visibility !== "private" && !value.rightsAttested ? (
              <p className="mt-2 text-xs text-red-300">
                Close this dialog and confirm the content-rights checkbox before publishing a public
                or unlisted test.
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPublishOpen(false)}
                className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-300 transition hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => save(true)}
                disabled={
                  busy !== null || (value.visibility !== "private" && !value.rightsAttested)
                }
                data-testid="confirm-publish"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300 disabled:opacity-50"
              >
                {busy === "publishing" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                Publish now
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
