import "server-only";

import { GoogleGenAI, Type, type GenerateContentConfig, type Schema } from "@google/genai";
import { z } from "zod";
import type {
  Difficulty,
  ParsedDocument,
  ParsedQuestion,
  QuestionOption,
  QuestionType,
} from "@examforge/core";
import type { PdfPageText } from "@examforge/core";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
const MAX_INPUT_CHARS = 90_000;
const ALPHABET = "ABCDEFGH".split("");

const aiQuestionSchema = z.object({
  number: z.union([z.string(), z.number()]).transform((value) => String(value)),
  type: z.enum(["single_choice", "multi_choice", "true_false", "numeric", "short_answer"]),
  prompt: z.string().min(1),
  options: z
    .array(
      z.object({
        label: z.string().max(8).default(""),
        text: z.string().max(3000),
      }),
    )
    .max(10)
    .default([]),
  correctAnswer: z
    .union([z.string(), z.number(), z.array(z.string())])
    .transform((value) => (Array.isArray(value) ? value.join(", ") : String(value))),
  explanation: z.string().max(4000).optional(),
  topic: z.string().max(120).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]).optional(),
  marks: z.number().min(0).max(100).optional(),
  sourcePage: z.number().int().min(1).max(10_000).optional(),
  confidence: z.number().min(0).max(1).optional(),
});

const aiDocumentSchema = z.object({
  title: z.string().max(200).optional(),
  durationMinutes: z.number().int().min(1).max(600).optional(),
  questions: z.array(aiQuestionSchema).min(1),
});

export interface StructuredDocument {
  document: ParsedDocument;
  provider: "gemini" | "heuristic";
  warnings: string[];
}

const questionResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    number: { type: Type.STRING },
    type: {
      type: Type.STRING,
      enum: ["single_choice", "multi_choice", "true_false", "numeric", "short_answer"],
    },
    prompt: { type: Type.STRING },
    options: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          text: { type: Type.STRING },
        },
        required: ["label", "text"],
      },
    },
    correctAnswer: { type: Type.STRING },
    explanation: { type: Type.STRING },
    topic: { type: Type.STRING },
    difficulty: { type: Type.STRING, enum: ["easy", "medium", "hard"] },
    marks: { type: Type.NUMBER },
    sourcePage: { type: Type.INTEGER },
    confidence: { type: Type.NUMBER },
  },
  required: ["number", "type", "prompt", "options", "correctAnswer"],
};

const documentResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    durationMinutes: { type: Type.INTEGER },
    questions: { type: Type.ARRAY, items: questionResponseSchema },
  },
  required: ["questions"],
};

function splitLabels(answer: string): string[] {
  return answer
    .split(/\s*(?:[,;&/]|\band\b)\s*/i)
    .map((label) => label.trim().toUpperCase())
    .filter(Boolean);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normaliseOptions(raw: { label: string; text: string }[]): QuestionOption[] {
  const options: QuestionOption[] = [];

  raw.forEach((option, index) => {
    const text = option.text.trim();
    if (!text) return;
    const label = (option.label.trim() || ALPHABET[index] || String(index + 1)).toUpperCase();
    if (options.some((existing) => existing.label === label)) return;
    options.push({ label, text });
  });

  return options;
}

function normaliseAiQuestion(
  raw: z.infer<typeof aiQuestionSchema>,
  pageCount: number,
  warnings: string[],
): ParsedQuestion {
  const number = raw.number.trim() || "?";
  let type: QuestionType = raw.type;
  let options = normaliseOptions(raw.options);
  const answerText = raw.correctAnswer.trim();
  const issues: string[] = [];

  if (type === "true_false" && options.length < 2) {
    options = [
      { label: "true", text: "True" },
      { label: "false", text: "False" },
    ];
  }

  if (
    (type === "single_choice" || type === "multi_choice" || type === "true_false") &&
    options.length < 2
  ) {
    issues.push("marked as a choice question but fewer than two options were found.");
    type = "short_answer";
  }

  let correctAnswer: ParsedQuestion["correctAnswer"] = "";
  let correctLabels: string[] = [];

  if (type === "multi_choice") {
    const labels = splitLabels(answerText).filter((label) =>
      options.some((option) => option.label === label),
    );
    if (labels.length === 0) issues.push("no valid correct option labels were found.");
    correctLabels = labels;
    correctAnswer = labels;
  } else if (type === "single_choice" || type === "true_false") {
    const labels = options.map((option) => option.label);
    let label = answerText.toUpperCase();

    if (!labels.includes(label)) {
      const byText = options.find(
        (option) => option.text.trim().toLowerCase() === answerText.toLowerCase(),
      );
      if (byText) label = byText.label;
    }

    if (!labels.includes(label) && type === "true_false") {
      if (/^t(rue)?$/i.test(answerText)) label = labels[0] ?? "true";
      else if (/^f(alse)?$/i.test(answerText)) label = labels[1] ?? "false";
    }

    if (labels.includes(label)) {
      correctLabels = [label];
      correctAnswer = label;
    } else if (answerText) {
      issues.push(`answer "${answerText}" does not match an option label.`);
    }
  } else if (type === "numeric") {
    const numeric = Number(answerText.replace(/,/g, ""));
    if (Number.isFinite(numeric)) {
      correctAnswer = numeric;
    } else if (answerText) {
      issues.push("numeric question has a non-numeric answer.");
      type = "short_answer";
      correctAnswer = answerText;
    }
  } else {
    correctAnswer = answerText;
  }

  if (type === "numeric" || type === "short_answer") {
    options = [];
  }

  const missingAnswer =
    correctAnswer === "" ||
    (Array.isArray(correctAnswer) && correctAnswer.length === 0) ||
    (typeof correctAnswer === "string" && correctAnswer.trim().length === 0);

  if (missingAnswer) issues.push("correct answer is missing.");

  for (const issue of issues) {
    warnings.push(`Question ${number}: ${issue}`);
  }

  const confidence = clamp(
    (raw.confidence ?? 0.8) - (missingAnswer ? 0.35 : 0) - (issues.length > 0 ? 0.1 : 0),
    0.1,
    0.98,
  );

  return {
    number,
    type,
    prompt: raw.prompt.trim(),
    options,
    correctLabels,
    correctAnswer,
    explanation: raw.explanation?.trim() || undefined,
    topic: raw.topic?.trim() || undefined,
    difficulty: (raw.difficulty ?? "medium") as Difficulty,
    marks: raw.marks && raw.marks > 0 ? raw.marks : 1,
    negativeMarks: 0,
    confidence: Number(confidence.toFixed(2)),
    sourcePage:
      raw.sourcePage && raw.sourcePage >= 1 && raw.sourcePage <= pageCount ? raw.sourcePage : 1,
  };
}

function buildPrompt(pages: PdfPageText[], heuristic: ParsedDocument) {
  let text = pages.map((page) => `--- PAGE ${page.pageNumber} ---\n${page.text}`).join("\n\n");

  let truncated = false;
  if (text.length > MAX_INPUT_CHARS) {
    text = text.slice(0, MAX_INPUT_CHARS);
    truncated = true;
  }

  const hint = [
    heuristic.title ? `Detected title: ${heuristic.title}` : null,
    heuristic.durationMinutes ? `Detected duration: ${heuristic.durationMinutes} minutes` : null,
    `Heuristic parser detected ${heuristic.questions.length} question(s).`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    truncated,
    prompt: `You convert exam question papers into strict JSON for a mock-test app.

TASK
Extract every numbered question and any options from the PDF text below. Map the answer key to the question, including answers written directly after a question.

RULES
- Use only content present in the text. Never invent questions, options, answers or explanations.
- Preserve the original wording, numbers, units and symbols as plain text.
- Remove page headers, footers, page numbers and inline "Answer:" / "Ans:" labels from the question text.
- A paper may have no options at all. For fill-in-the-blank, one-line answers, definitions or explanations, use short_answer and return an empty options array.
- Type must be one of: single_choice, multi_choice, true_false, numeric, short_answer.
- For single_choice / true_false, correctAnswer is ONE option label (e.g. "B").
- For multi_choice, correctAnswer is a comma-separated list of ALL correct labels (e.g. "A, C").
- For numeric, correctAnswer is the number as a string (e.g. "9.8"). Use numeric when the expected answer is a number and there are no options.
- For short_answer, correctAnswer is the expected text exactly as written.
- If the answer key is missing for a question, use an empty string; do not guess.
- option labels should be A, B, C... in the order shown. For short_answer and numeric, return [].
- sourcePage is the PAGE number containing the question.
- confidence is 0-1: how certain you are about the question, options and answer.
- Keep the number of questions equal to the paper. Do not merge or split questions.

${hint}

PDF TEXT
${text}`,
  };
}

function heuristicFallback(heuristic: ParsedDocument, extraWarnings: string[]): StructuredDocument {
  return {
    document: {
      ...heuristic,
      warnings: [...extraWarnings, ...heuristic.warnings],
    },
    provider: "heuristic",
    warnings: [...extraWarnings, ...heuristic.warnings],
  };
}

/**
 * Use Gemini to structure the extracted text, then fall back to the pure
 * heuristic parser on any failure. The review step is always mandatory.
 */
export async function structureWithGemini(
  pages: PdfPageText[],
  heuristic: ParsedDocument,
): Promise<StructuredDocument> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return heuristicFallback(heuristic, [
      "Gemini is not configured. Used the heuristic parser; review questions carefully.",
    ]);
  }

  const { prompt, truncated } = buildPrompt(pages, heuristic);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const config: GenerateContentConfig = {
      responseMimeType: "application/json",
      responseSchema: documentResponseSchema,
      temperature: 0.1,
      maxOutputTokens: 16_384,
    };

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config,
    });

    const text = response.text;
    if (!text) throw new Error("Gemini returned an empty response.");

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      const cleaned = text
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/i, "")
        .trim();
      json = JSON.parse(cleaned);
    }

    const parsed = aiDocumentSchema.safeParse(json);
    if (!parsed.success) {
      throw new Error(`Gemini response did not match the expected schema: ${parsed.error.message}`);
    }

    const requiredCount = Math.max(1, Math.ceil(heuristic.questions.length * 0.5));
    if (heuristic.questions.length > 0 && parsed.data.questions.length < requiredCount) {
      throw new Error(
        `Gemini returned ${parsed.data.questions.length} questions, expected at least ${requiredCount}.`,
      );
    }

    const warnings: string[] = [];
    if (truncated) {
      warnings.push(
        "The PDF was long, so only the first part was sent to Gemini. Check for missing questions.",
      );
    }

    const questions = parsed.data.questions.map((question) =>
      normaliseAiQuestion(question, pages.length, warnings),
    );

    if (heuristic.questions.length > 0 && questions.length < heuristic.questions.length) {
      warnings.push(
        `Gemini returned ${questions.length} questions while the heuristic parser found ${heuristic.questions.length}. Check for merged or missing questions.`,
      );
    }

    const missing = questions.filter((question) => {
      if (Array.isArray(question.correctAnswer)) return question.correctAnswer.length === 0;
      return question.correctAnswer === "";
    }).length;

    if (missing > 0) {
      warnings.push(`${missing} question(s) are missing an answer key entry.`);
    }

    warnings.unshift(
      "Structured with Gemini from the PDF text layer. Verify every question and answer before publishing.",
    );

    const document: ParsedDocument = {
      title: parsed.data.title?.trim() || heuristic.title,
      subject: heuristic.subject,
      examType: heuristic.examType,
      durationMinutes: parsed.data.durationMinutes ?? heuristic.durationMinutes,
      questions,
      warnings,
    };

    return { document, provider: "gemini", warnings };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Gemini error";
    console.error("Gemini structuring failed:", message);
    return heuristicFallback(heuristic, [
      `Gemini structuring failed (${message.slice(0, 180)}). Used the heuristic parser instead; review carefully.`,
    ]);
  }
}
