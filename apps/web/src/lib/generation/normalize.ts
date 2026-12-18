import { z } from "zod";
import type { AnswerValue, Difficulty, QuestionOption, QuestionType } from "@examforge/core";
import { GenerationError } from "./errors";
import type { GenerationInput } from "./schema";

const MAX_PROMPT_CHARS = 5000;
const MAX_EXPLANATION_CHARS = 4000;
const MAX_OPTION_CHARS = 2000;
const MAX_SHORT_ANSWER_CHARS = 500;

const rawOptionSchema = z.object({
  label: z.string(),
  text: z.string(),
});

const rawQuestionSchema = z.object({
  type: z.string(),
  prompt: z.string(),
  options: z.array(rawOptionSchema).max(8).optional().default([]),
  correctAnswer: z.union([z.string(), z.number(), z.array(z.string())]),
  explanation: z.string().optional().default(""),
  topic: z.string().optional().default(""),
  difficulty: z.string().optional().default("medium"),
});

const rawGeneratedTestSchema = z.object({
  title: z.string().optional().default(""),
  description: z.string().optional().default(""),
  questions: z.array(rawQuestionSchema).min(1),
});

export interface GeneratedQuestion {
  type: QuestionType;
  prompt: string;
  options: QuestionOption[];
  correctAnswer: AnswerValue;
  explanation: string;
  topic: string;
  difficulty: Difficulty;
  marks: number;
}

export interface GeneratedTestDocument {
  title: string;
  description: string;
  questions: GeneratedQuestion[];
}

const QUESTION_TYPES = new Set<QuestionType>([
  "single_choice",
  "multi_choice",
  "true_false",
  "numeric",
  "short_answer",
]);

function invalid(message: string): never {
  throw new GenerationError("invalid_response", message);
}

function answerText(value: string | number | string[]): string {
  if (Array.isArray(value)) return value.join(", ");
  return String(value).trim();
}

function fallbackTopic(input: GenerationInput): string {
  const first = input.topics
    .split(/[\n,;]+/)
    .map((part) => part.trim())
    .find(Boolean);
  return (first ?? "General").slice(0, 80);
}

function fallbackDifficulty(input: GenerationInput): Difficulty {
  return input.difficulty === "mixed" ? "medium" : input.difficulty;
}

function normaliseDifficulty(raw: string, fallback: Difficulty): Difficulty {
  const value = raw.trim().toLowerCase();
  return value === "easy" || value === "medium" || value === "hard" ? value : fallback;
}

function normaliseOptions(rawOptions: { label: string; text: string }[]): QuestionOption[] {
  const options = rawOptions.map((option) => ({
    label: option.label.trim().toUpperCase(),
    text: option.text.trim(),
  }));

  if (options.length !== 4) {
    invalid("Choice questions must have exactly four options.");
  }

  for (const option of options) {
    if (!option.label || option.label.length > 8)
      invalid("An option label is missing or too long.");
    if (!option.text) invalid("An option is missing its text.");
    if (option.text.length > MAX_OPTION_CHARS) invalid("An option is too long.");
  }

  if (new Set(options.map((option) => option.label)).size !== options.length) {
    invalid("Option labels must be unique.");
  }

  return options;
}

function matchChoiceLabel(raw: string, options: QuestionOption[]): string | null {
  const answer = raw.trim();
  if (!answer) return null;

  const direct = options.find((option) => option.label === answer.toUpperCase());
  if (direct) return direct.label;

  const shorthand = /^(?:option\s+)?([A-Za-z])[.)\]]?$/.exec(answer);
  if (shorthand) {
    const byLetter = options.find((option) => option.label === (shorthand[1] ?? "").toUpperCase());
    if (byLetter) return byLetter.label;
  }

  const byText = options.find((option) => option.text.toLowerCase() === answer.toLowerCase());
  return byText?.label ?? null;
}

function normaliseChoiceAnswer(
  raw: string | string[],
  options: QuestionOption[],
  multi: boolean,
): string | string[] {
  if (!multi) {
    const label = matchChoiceLabel(Array.isArray(raw) ? (raw[0] ?? "") : raw, options);
    if (!label) invalid("A single-choice answer does not match any option.");
    return label;
  }

  const answer = Array.isArray(raw) ? raw.join(", ") : raw;
  const upperAnswer = answer.toUpperCase();
  const labels = options
    .map((option) => option.label)
    .filter((label) => {
      if (Array.isArray(raw)) return raw.some((part) => part.trim().toUpperCase() === label);
      return new RegExp(`(^|[^A-Z0-9])${label}($|[^A-Z0-9])`).test(upperAnswer);
    });

  if (labels.length === 0) {
    // Fall back to exact option text matches for models that ignore the label rule.
    const byText = options
      .filter((option) =>
        answer
          .split(",")
          .map((part) => part.trim().toLowerCase())
          .includes(option.text.toLowerCase()),
      )
      .map((option) => option.label);
    if (byText.length === 0) invalid("A multiple-choice answer does not match any option.");
    return byText;
  }

  return labels;
}

function normaliseTrueFalseAnswer(raw: string | string[]): "true" | "false" {
  const answer = (Array.isArray(raw) ? (raw[0] ?? "") : raw).trim().toLowerCase();
  if (/^(true|t|yes|1)$/.test(answer)) return "true";
  if (/^(false|f|no|0)$/.test(answer)) return "false";
  invalid("A true/false answer must be true or false.");
}

function normaliseNumericAnswer(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) invalid("A numeric answer is missing.");
  const value = Number(cleaned);
  if (!Number.isFinite(value)) invalid("A numeric answer is not a finite number.");
  return value;
}

function normaliseQuestion(
  raw: z.infer<typeof rawQuestionSchema>,
  input: GenerationInput,
  index: number,
): GeneratedQuestion {
  const type = raw.type.trim() as QuestionType;
  if (!QUESTION_TYPES.has(type)) invalid(`Question ${index + 1} has an unknown type.`);
  if (input.style === "mcq" && type !== "single_choice") {
    invalid(`Question ${index + 1} must be single-choice because MCQ-only style was requested.`);
  }

  const prompt = raw.prompt.trim();
  if (!prompt) invalid(`Question ${index + 1} is missing its prompt.`);
  if (prompt.length > MAX_PROMPT_CHARS) invalid(`Question ${index + 1} is too long.`);

  const explanation = raw.explanation.trim();
  if (!explanation) invalid(`Question ${index + 1} is missing an explanation.`);
  if (explanation.length > MAX_EXPLANATION_CHARS) {
    invalid(`Question ${index + 1} explanation is too long.`);
  }

  const answerRaw = Array.isArray(raw.correctAnswer)
    ? raw.correctAnswer.map((part) => String(part))
    : String(raw.correctAnswer);
  const topic = raw.topic.trim().slice(0, 80) || fallbackTopic(input);
  const difficulty = normaliseDifficulty(raw.difficulty, fallbackDifficulty(input));

  if (type === "single_choice") {
    const options = normaliseOptions(raw.options);
    const correctAnswer = normaliseChoiceAnswer(answerRaw, options, false) as string;
    return { type, prompt, options, correctAnswer, explanation, topic, difficulty, marks: 1 };
  }

  if (type === "multi_choice") {
    const options = normaliseOptions(raw.options);
    const correctAnswer = normaliseChoiceAnswer(answerRaw, options, true) as string[];
    return { type, prompt, options, correctAnswer, explanation, topic, difficulty, marks: 1 };
  }

  if (type === "true_false") {
    const options: QuestionOption[] = [
      { label: "true", text: "True" },
      { label: "false", text: "False" },
    ];
    const correctAnswer = normaliseTrueFalseAnswer(
      Array.isArray(raw.correctAnswer) ? raw.correctAnswer : String(raw.correctAnswer),
    );
    return { type, prompt, options, correctAnswer, explanation, topic, difficulty, marks: 1 };
  }

  if (type === "numeric") {
    const correctAnswer = normaliseNumericAnswer(answerText(raw.correctAnswer));
    return { type, prompt, options: [], correctAnswer, explanation, topic, difficulty, marks: 1 };
  }

  const correctAnswer = answerText(raw.correctAnswer);
  if (!correctAnswer) invalid(`Question ${index + 1} is missing its short answer.`);
  if (correctAnswer.length > MAX_SHORT_ANSWER_CHARS) {
    invalid(`Question ${index + 1} short answer is too long.`);
  }
  return { type, prompt, options: [], correctAnswer, explanation, topic, difficulty, marks: 1 };
}

/** Validate and normalise the model's structured output into editor-safe data. */
export function normaliseGeneratedTest(
  raw: unknown,
  input: GenerationInput,
): GeneratedTestDocument {
  const parsed = rawGeneratedTestSchema.safeParse(raw);
  if (!parsed.success) {
    invalid("The generated test did not match the expected JSON structure.");
  }

  const data = parsed.data;
  if (data.questions.length !== input.questionCount) {
    invalid(
      `Expected ${input.questionCount} generated questions but received ${data.questions.length}.`,
    );
  }

  const rawTitle = data.title.trim();
  const fallbackTitle = `Practice test: ${input.topics.trim().slice(0, 160)}`.slice(0, 200);

  return {
    title: rawTitle.length >= 3 ? rawTitle.slice(0, 200) : fallbackTitle,
    description: data.description.trim().slice(0, 2000),
    questions: data.questions.map((question, index) => normaliseQuestion(question, input, index)),
  };
}
