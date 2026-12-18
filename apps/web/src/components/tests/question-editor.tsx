"use client";

import { ArrowDown, ArrowUp, Copy, Info, Plus, Trash2, X } from "lucide-react";
import { REVIEW_CONFIDENCE_THRESHOLD, type AnswerValue } from "@examforge/core";
import { Badge, Field, Input, Select, Textarea } from "@/components/ui/form";
import type { EditorQuestion, EditorSection, EditorQuestionType } from "@/lib/test-schema";

const ALPHABET = "ABCDEFGH".split("");

function reindexOptions(options: EditorQuestion["options"]): EditorQuestion["options"] {
  return options.map((option, index) => ({
    ...option,
    label: ALPHABET[index] ?? String(index + 1),
  }));
}

function defaultOptions(): EditorQuestion["options"] {
  return ALPHABET.slice(0, 4).map((label) => ({ label, text: "" }));
}

const typeLabels: Record<EditorQuestionType, string> = {
  single_choice: "Single choice",
  multi_choice: "Multiple choice",
  true_false: "True / false",
  numeric: "Numeric",
  short_answer: "Short answer",
};

interface QuestionEditorProps {
  question: EditorQuestion;
  index: number;
  sections: EditorSection[];
  onChange: (patch: Partial<EditorQuestion>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove: (direction: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  showSectionSelect: boolean;
  imagePreviewUrl?: string;
}

function isQuestionAnswerMissing(question: EditorQuestion): boolean {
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

export function QuestionEditor({
  question,
  index,
  sections,
  onChange,
  onDelete,
  onDuplicate,
  onMove,
  canMoveUp,
  canMoveDown,
  showSectionSelect,
  imagePreviewUrl,
}: QuestionEditorProps) {
  const isChoice = question.type === "single_choice" || question.type === "true_false";
  const isMulti = question.type === "multi_choice";
  const lowConfidence =
    typeof question.confidence === "number" && question.confidence < REVIEW_CONFIDENCE_THRESHOLD;
  const answerMissing = isQuestionAnswerMissing(question);

  function changeType(type: EditorQuestionType) {
    if (type === question.type) return;

    if (type === "single_choice" || type === "multi_choice") {
      const options =
        question.options.length >= 2 && question.type !== "true_false"
          ? reindexOptions(question.options)
          : defaultOptions();
      const labels = options.map((option) => option.label);
      const answer =
        typeof question.correctAnswer === "string" && labels.includes(question.correctAnswer)
          ? question.correctAnswer
          : "";

      onChange({
        type,
        options,
        correctAnswer: type === "multi_choice" ? (answer ? [answer] : []) : answer,
      });
      return;
    }

    if (type === "true_false") {
      onChange({
        type,
        options: [
          { label: "true", text: "True" },
          { label: "false", text: "False" },
        ],
        correctAnswer: "",
      });
      return;
    }

    onChange({
      type,
      options: [],
      correctAnswer: type === "numeric" ? 0 : "",
    });
  }

  function updateOptionText(optionIndex: number, text: string) {
    onChange({
      options: question.options.map((option, current) =>
        current === optionIndex ? { ...option, text } : option,
      ),
    });
  }

  function addOption() {
    if (question.options.length >= 8) return;
    onChange({ options: reindexOptions([...question.options, { label: "", text: "" }]) });
  }

  function removeOption(optionIndex: number) {
    if (question.options.length <= 2) return;

    const removed = question.options[optionIndex];
    if (!removed) return;

    const kept = question.options.filter((_, current) => current !== optionIndex);
    const next = reindexOptions(kept);
    const labelMap = new Map(kept.map((option, current) => [option.label, next[current]?.label]));

    let correctAnswer: AnswerValue = question.correctAnswer;
    if (Array.isArray(correctAnswer)) {
      correctAnswer = correctAnswer
        .map((label) => labelMap.get(label))
        .filter((label): label is string => Boolean(label));
    } else if (typeof correctAnswer === "string") {
      correctAnswer = labelMap.get(correctAnswer) ?? "";
    }

    onChange({ options: next, correctAnswer });
  }

  function setSingleAnswer(label: string) {
    onChange({ correctAnswer: label });
  }

  function toggleMultiAnswer(label: string) {
    const current = Array.isArray(question.correctAnswer) ? question.correctAnswer : [];
    const next = current.includes(label)
      ? current.filter((item) => item !== label)
      : [...current, label];
    onChange({ correctAnswer: next });
  }

  return (
    <div
      id={`question-card-${index}`}
      className="card-surface rounded-xl p-4 sm:p-5"
      data-testid={`question-${index}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-md bg-emerald-400/15 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/25">
            {index + 1}
          </span>
          <Select
            aria-label={`Question ${index + 1} type`}
            value={question.type}
            onChange={(event) => changeType(event.target.value as EditorQuestionType)}
            className="h-8 w-auto min-w-36 text-xs"
          >
            {Object.entries(typeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>

          {showSectionSelect ? (
            <Select
              aria-label={`Question ${index + 1} section`}
              value={question.sectionKey}
              onChange={(event) => onChange({ sectionKey: event.target.value })}
              className="h-8 w-auto max-w-40 text-xs"
            >
              {sections.map((section) => (
                <option key={section.key} value={section.key}>
                  {section.title || "Untitled section"}
                </option>
              ))}
            </Select>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={!canMoveUp}
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-25"
            title="Move up"
            aria-label="Move question up"
          >
            <ArrowUp className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={!canMoveDown}
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-white disabled:opacity-25"
            title="Move down"
            aria-label="Move question down"
          >
            <ArrowDown className="size-4" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-white/5 hover:text-white"
            title="Duplicate"
            aria-label="Duplicate question"
          >
            <Copy className="size-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-500/10 hover:text-red-300"
            title="Delete"
            aria-label="Delete question"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <Textarea
          aria-label={`Question ${index + 1} text`}
          data-testid={`question-prompt-${index}`}
          value={question.prompt}
          onChange={(event) => onChange({ prompt: event.target.value })}
          placeholder="Write the question exactly as it should appear in the exam."
          className="min-h-20"
        />
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          {question.sourcePage ? <Badge tone="sky">PDF page {question.sourcePage}</Badge> : null}
          {answerMissing ? <Badge tone="red">Answer missing</Badge> : null}
          {typeof question.confidence === "number" ? (
            <Badge tone={question.confidence >= 0.75 ? "emerald" : "amber"}>
              Parser confidence {Math.round(question.confidence * 100)}%
            </Badge>
          ) : null}
          {lowConfidence ? (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Info className="size-3.5" /> Low confidence - check carefully
            </span>
          ) : null}
          {lowConfidence ? (
            <button
              type="button"
              data-testid={`confirm-question-${index}`}
              onClick={() => onChange({ confidence: null })}
              className="rounded-md border border-amber-300/30 bg-amber-400/10 px-2 py-1 text-[11px] font-medium text-amber-100 transition hover:border-amber-200/60"
            >
              Mark reviewed
            </button>
          ) : null}
        </div>
      </div>

      {question.imageUrl ? (
        <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-2">
          {imagePreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imagePreviewUrl}
              alt={`Figure for question ${index + 1}`}
              className="max-h-72 w-auto rounded border border-white/10 bg-white object-contain"
            />
          ) : (
            <p className="px-1 py-2 text-xs text-slate-500">
              Figure attached, but the preview could not be loaded. It will still be available in
              review attempts.
            </p>
          )}
          <button
            type="button"
            onClick={() => onChange({ imageUrl: "" })}
            className="mt-2 rounded-md border border-white/15 px-2 py-1 text-[11px] text-slate-300 transition hover:border-red-400/40 hover:text-red-200"
          >
            Remove figure
          </button>
        </div>
      ) : null}

      {isChoice || isMulti ? (
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300">
              Options <span className="text-slate-500">(mark the correct answer)</span>
            </p>
            {question.type !== "true_false" && question.options.length < 8 ? (
              <button
                type="button"
                onClick={addOption}
                className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:text-emerald-200"
              >
                <Plus className="size-3.5" /> Add option
              </button>
            ) : null}
          </div>

          {question.options.map((option, optionIndex) => (
            <div
              key={`${question.key}-${optionIndex}`}
              className="flex items-center gap-2 rounded-lg border border-white/8 bg-black/20 px-2 py-1.5"
            >
              {isMulti ? (
                <input
                  type="checkbox"
                  aria-label={`Mark option ${option.label} correct`}
                  data-testid={`correct-${index}-${optionIndex}`}
                  checked={
                    Array.isArray(question.correctAnswer) &&
                    question.correctAnswer.includes(option.label)
                  }
                  onChange={() => toggleMultiAnswer(option.label)}
                  className="size-4 shrink-0 accent-emerald-400"
                />
              ) : (
                <input
                  type="radio"
                  aria-label={`Mark option ${option.label} correct`}
                  data-testid={`correct-${index}-${optionIndex}`}
                  checked={question.correctAnswer === option.label}
                  onChange={() => setSingleAnswer(option.label)}
                  className="size-4 shrink-0 accent-emerald-400"
                />
              )}

              <span className="w-6 shrink-0 text-center text-xs font-semibold text-slate-400">
                {question.type === "true_false" ? "" : option.label}
              </span>

              <Input
                aria-label={`Option ${option.label} text`}
                data-testid={`option-${index}-${optionIndex}`}
                value={option.text}
                onChange={(event) => updateOptionText(optionIndex, event.target.value)}
                placeholder={`Option ${option.label}`}
                className="h-8 border-transparent bg-transparent px-2 focus:border-emerald-400/40"
              />

              {question.type !== "true_false" && question.options.length > 2 ? (
                <button
                  type="button"
                  onClick={() => removeOption(optionIndex)}
                  className="rounded p-1 text-slate-500 transition hover:bg-red-500/10 hover:text-red-300"
                  aria-label={`Remove option ${option.label}`}
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          ))}

          {Array.isArray(question.correctAnswer) && question.correctAnswer.length === 0 ? (
            <p className="text-xs text-amber-300">Select at least one correct option.</p>
          ) : null}
          {typeof question.correctAnswer === "string" && !question.correctAnswer ? (
            <p className="text-xs text-amber-300">Select the correct option.</p>
          ) : null}
        </div>
      ) : null}

      {question.type === "numeric" ? (
        <div className="mt-4 max-w-xs">
          <Field label="Correct numeric answer" htmlFor={`numeric-${question.key}`}>
            <Input
              id={`numeric-${question.key}`}
              type="number"
              step="any"
              value={typeof question.correctAnswer === "number" ? question.correctAnswer : ""}
              onChange={(event) =>
                onChange({
                  correctAnswer: event.target.value === "" ? 0 : Number(event.target.value),
                })
              }
            />
          </Field>
        </div>
      ) : null}

      {question.type === "short_answer" ? (
        <div className="mt-4">
          <Field label="Expected answer" htmlFor={`short-${question.key}`}>
            <Input
              id={`short-${question.key}`}
              value={typeof question.correctAnswer === "string" ? question.correctAnswer : ""}
              onChange={(event) => onChange({ correctAnswer: event.target.value })}
              placeholder="Accepted answer for auto-scoring"
            />
          </Field>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Marks">
          <Input
            type="number"
            min={0.25}
            step={0.25}
            value={question.marks}
            onChange={(event) => onChange({ marks: Number(event.target.value) || 1 })}
            className="h-9"
          />
        </Field>
        <Field label="Negative marks">
          <Input
            type="number"
            min={0}
            step={0.25}
            value={question.negativeMarks}
            onChange={(event) => onChange({ negativeMarks: Number(event.target.value) || 0 })}
            className="h-9"
          />
        </Field>
        <Field label="Topic">
          <Input
            value={question.topic ?? ""}
            onChange={(event) => onChange({ topic: event.target.value })}
            placeholder="e.g. Kinematics"
            className="h-9"
          />
        </Field>
        <Field label="Difficulty">
          <Select
            value={question.difficulty}
            onChange={(event) =>
              onChange({ difficulty: event.target.value as EditorQuestion["difficulty"] })
            }
            className="h-9"
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
      </div>

      <details className="mt-3 rounded-lg border border-white/8 bg-black/10 px-3 py-2">
        <summary className="cursor-pointer text-xs text-slate-400">Explanation (optional)</summary>
        <Textarea
          aria-label={`Question ${index + 1} explanation`}
          value={question.explanation ?? ""}
          onChange={(event) => onChange({ explanation: event.target.value })}
          placeholder="Shown with the answer after submission."
          className="mt-2 min-h-16 text-sm"
        />
      </details>
    </div>
  );
}
