import "server-only";

import {
  GoogleGenAI,
  Type,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GenerateContentResponse,
  type Schema,
} from "@google/genai";
import { z } from "zod";
import {
  mergeVerification,
  type Difficulty,
  type ParsedDocument,
  type ParsedQuestion,
  type PdfPageText,
  type QuestionOption,
  type QuestionType,
  type VerificationSummary,
} from "@examforge/core";
import {
  InlineBudgetExceededError,
  ensureInlineBudget,
  isTimeoutError,
  remainingBudgetMs,
  requestTimeoutMs,
} from "./handoff";

const MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";
const VERIFY_MODEL = process.env.GEMINI_VERIFY_MODEL ?? "gemini-3.5-flash";
const MAX_INPUT_CHARS = 90_000;
const MAX_VERIFY_CHARS = 60_000;
const MAX_VISION_PAGES = 24;
const MAX_DIAGRAM_PARTS = 16;
const MAX_VERIFY_IMAGES = 16;
const GEMINI_REQUEST_TIMEOUT_MS = 90_000;
const ALPHABET = "ABCDEFGH".split("");

function clampTimeout(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = raw ? Number(raw) : Number.NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

const VERIFY_MODEL_TIMEOUT_MS = clampTimeout(
  process.env.GEMINI_VERIFY_TIMEOUT_MS,
  15_000,
  5_000,
  45_000,
);
const VERIFY_TOTAL_TIMEOUT_MS = Math.min(45_000, VERIFY_MODEL_TIMEOUT_MS * 2);

function isTransientGeminiError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : JSON.stringify(error);
  return /\b(?:429|500|502|503|UNAVAILABLE|RESOURCE_EXHAUSTED|INTERNAL|high demand)\b/i.test(text);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface GeminiRetryOptions {
  attempts?: number;
  deadlineAt?: number;
  deadlineMessage?: string;
}

async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: GenerateContentParameters,
  options: GeminiRetryOptions = {},
): Promise<GenerateContentResponse> {
  const attempts = options.attempts ?? 2;
  const deadlineAt = options.deadlineAt;
  const deadlineMessage =
    options.deadlineMessage ?? "Gemini request exceeded the inline import budget.";
  ensureInlineBudget(deadlineAt, 250);
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await ai.models.generateContent(params);
    } catch (error) {
      lastError = error;
      if (
        deadlineAt !== undefined &&
        (isTimeoutError(error) || (remainingBudgetMs(deadlineAt) ?? 0) <= 500)
      ) {
        throw new InlineBudgetExceededError(deadlineMessage);
      }
      if (attempt >= attempts - 1 || !isTransientGeminiError(error)) throw error;

      const delay = 1500 * (attempt + 1);
      const remaining = remainingBudgetMs(deadlineAt);
      if (remaining !== undefined && remaining <= delay + 750) {
        throw new InlineBudgetExceededError(deadlineMessage);
      }
      await wait(delay);
      ensureInlineBudget(deadlineAt, 250);
    }
  }
  throw lastError;
}

export type DocumentMode = "typed" | "scanned" | "handwritten" | "mixed";

export interface VisionPageImage {
  pageNumber: number;
  data: Uint8Array;
  mimeType: "image/jpeg" | "image/png";
}

export interface DiagramInput {
  key: string;
  pageNumber: number;
  width: number;
  height: number;
  data: Uint8Array;
}

export interface StructureFeatures {
  pageCount: number;
  mode: DocumentMode;
  visionPages: VisionPageImage[];
  diagrams: DiagramInput[];
}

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
  tableText: z.string().max(8000).optional(),
  imageRefs: z.array(z.string().max(120)).max(6).optional(),
});

const aiDocumentSchema = z.object({
  title: z.string().max(200).optional(),
  durationMinutes: z.number().int().min(1).max(600).optional(),
  documentType: z.enum(["typed", "scanned", "handwritten", "mixed"]).optional(),
  questions: z.array(aiQuestionSchema).min(1),
});

const verificationIssueSchema = z.object({
  number: z.union([z.string(), z.number()]).transform((value) => String(value)),
  kind: z.enum(["answer_mismatch", "missing_answer", "option_mismatch", "question_mismatch"]),
  severity: z.enum(["warning", "error"]),
  message: z.string().min(1).max(1500),
  suggestedAnswer: z.string().max(500).optional(),
});

const verificationSchema = z.object({
  issues: z.array(verificationIssueSchema).max(300).default([]),
});

export interface StructureTimings {
  structuringMs: number;
  verificationMs: number;
}

export interface StructureOptions {
  deadlineAt?: number;
  onStage?: (stage: "verifying") => Promise<void> | void;
}

export interface StructuredDocument {
  document: ParsedDocument;
  provider: "gemini" | "heuristic";
  warnings: string[];
  timingsMs: StructureTimings;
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
    tableText: { type: Type.STRING },
    imageRefs: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["number", "type", "prompt", "options", "correctAnswer"],
};

const documentResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    durationMinutes: { type: Type.INTEGER },
    documentType: { type: Type.STRING, enum: ["typed", "scanned", "handwritten", "mixed"] },
    questions: { type: Type.ARRAY, items: questionResponseSchema },
  },
  required: ["questions"],
};

const verificationResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          number: { type: Type.STRING },
          kind: {
            type: Type.STRING,
            enum: ["answer_mismatch", "missing_answer", "option_mismatch", "question_mismatch"],
          },
          severity: { type: Type.STRING, enum: ["warning", "error"] },
          message: { type: Type.STRING },
          suggestedAnswer: { type: Type.STRING },
        },
        required: ["number", "kind", "severity", "message"],
      },
    },
  },
  required: ["issues"],
};

type ContentPart = { text: string } | { inlineData: { mimeType: string; data: string } };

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
  validDiagramKeys: Set<string>,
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

  const tableText = raw.tableText?.trim();
  const promptBase = raw.prompt.trim();
  const prompt =
    tableText && !promptBase.includes(tableText) ? `${promptBase}\n\n${tableText}` : promptBase;

  const matchedDiagram = (raw.imageRefs ?? []).find((key) => validDiagramKeys.has(key));

  return {
    number,
    type,
    prompt,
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
    imageUrl: matchedDiagram ? `asset:${matchedDiagram}` : undefined,
  };
}

interface PromptBundle {
  prompt: string;
  truncated: boolean;
  omittedVisionPages: number;
  omittedDiagrams: number;
}

function buildStructuringPrompt(
  pages: PdfPageText[],
  heuristic: ParsedDocument,
  features: StructureFeatures,
): PromptBundle {
  let text = pages.map((page) => `--- PAGE ${page.pageNumber} ---\n${page.text}`).join("\n\n");
  let truncated = false;
  if (text.length > MAX_INPUT_CHARS) {
    text = text.slice(0, MAX_INPUT_CHARS);
    truncated = true;
  }

  const sentVisionPages = features.visionPages.slice(0, MAX_VISION_PAGES);
  const omittedVisionPages = Math.max(0, features.visionPages.length - sentVisionPages.length);
  const sentDiagrams = features.diagrams.slice(0, MAX_DIAGRAM_PARTS);
  const omittedDiagrams = Math.max(0, features.diagrams.length - sentDiagrams.length);

  const hint = [
    heuristic.title ? `Detected title: ${heuristic.title}` : null,
    heuristic.durationMinutes ? `Detected duration: ${heuristic.durationMinutes} minutes` : null,
    `Heuristic parser detected ${heuristic.questions.length} question(s).`,
    features.mode === "typed"
      ? "The PDF has a readable text layer."
      : "Some or all pages are scanned or handwritten; use the page images as the authoritative source for those pages.",
  ]
    .filter(Boolean)
    .join("\n");

  const diagramKeys = sentDiagrams.map(
    (diagram) => `${diagram.key} (page ${diagram.pageNumber}, ${diagram.width}x${diagram.height})`,
  );

  const prompt = `You convert exam question papers (typed, scanned or handwritten) into strict JSON for a mock-test app.

TASK
Extract every numbered question and any options from the PDF text and page images below. Map the answer key to the question, including answers written directly after a question.

RULES
- Use only content present in the text or images. Never invent questions, options, answers or explanations.
- Preserve the original wording, numbers, units, symbols, equations and tables as plain text.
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
- If a question contains a table, return the table as pipe-delimited rows in tableText (for example "| x | y |\\n| 1 | 2 |") and do not duplicate it in prompt.
- If a question depends on a diagram/figure, return the matching diagram key(s) from the DIAGRAM KEYS list in imageRefs. Use only listed keys. If no diagram key matches, return [].
- For handwritten pages, transcribe faithfully and lower confidence for unclear words or symbols. Do not silently normalize numbers or units.
- documentType must be one of: typed, scanned, handwritten, mixed.

${hint}

${diagramKeys.length > 0 ? `DIAGRAM KEYS\n${diagramKeys.join("\n")}\n` : ""}
${omittedVisionPages > 0 ? `Note: ${omittedVisionPages} vision page(s) were omitted because the PDF is too long. Mention uncertainty in confidence.\n` : ""}
${omittedDiagrams > 0 ? `Note: ${omittedDiagrams} diagram image(s) were omitted from this request.\n` : ""}

PDF TEXT
${text}`;

  return { prompt, truncated, omittedVisionPages, omittedDiagrams };
}

function inlineImagePart(data: Uint8Array, mimeType: string): ContentPart {
  return {
    inlineData: {
      mimeType,
      data: Buffer.from(data).toString("base64"),
    },
  };
}

function buildStructureParts(bundle: PromptBundle, features: StructureFeatures): ContentPart[] {
  const parts: ContentPart[] = [{ text: bundle.prompt }];

  features.visionPages.slice(0, MAX_VISION_PAGES).forEach((page) => {
    parts.push({ text: `\n--- PAGE ${page.pageNumber} IMAGE ---` });
    parts.push(inlineImagePart(page.data, page.mimeType));
  });

  features.diagrams.slice(0, MAX_DIAGRAM_PARTS).forEach((diagram) => {
    parts.push({
      text: `\n--- DIAGRAM ${diagram.key} (page ${diagram.pageNumber}) ---`,
    });
    parts.push(inlineImagePart(diagram.data, "image/png"));
  });

  parts.push({ text: "\nReturn the structured JSON now." });
  return parts;
}

function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const cleaned = text
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/i, "")
      .trim();
    return JSON.parse(cleaned);
  }
}

function verifyPrompt(pages: PdfPageText[], document: ParsedDocument, hasVision: boolean): string {
  let text = pages.map((page) => `--- PAGE ${page.pageNumber} ---\n${page.text}`).join("\n\n");
  if (text.length > MAX_VERIFY_CHARS) text = text.slice(0, MAX_VERIFY_CHARS);

  const questions = document.questions.map((question) => ({
    number: question.number,
    type: question.type,
    prompt: question.prompt,
    options: question.options,
    correctAnswer: question.correctAnswer,
    sourcePage: question.sourcePage,
  }));

  return `You are an independent second-model verifier for an exam-ingestion pipeline.

Audit the extracted questions below against the source PDF text${hasVision ? " and page images" : ""}.
Focus on:
1. Correct answer key mapping (answer labels, numeric answers, short answers).
2. Option labels/order and question type.
3. Missing or misread questions, tables or numbers.

Return ONLY real discrepancies as issues. Use severity "error" for a wrong/missing answer or wrong options, and "warning" for minor transcription uncertainty. For an answer mismatch, provide suggestedAnswer using the same format as correctAnswer. If everything matches, return {"issues": []}. Do not invent issues.

EXTRACTED QUESTIONS
${JSON.stringify(questions)}

SOURCE TEXT
${text}`;
}

async function verifyDocument(
  pages: PdfPageText[],
  document: ParsedDocument,
  features: StructureFeatures,
  options: StructureOptions = {},
): Promise<VerificationSummary> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini is not configured.");

  const verifyDeadlineAt = Date.now() + VERIFY_TOTAL_TIMEOUT_MS;
  const overallDeadlineAt =
    options.deadlineAt !== undefined
      ? Math.min(options.deadlineAt, verifyDeadlineAt)
      : verifyDeadlineAt;
  const visionPages = features.visionPages.slice(0, MAX_VERIFY_IMAGES);
  const parts: ContentPart[] = [{ text: verifyPrompt(pages, document, visionPages.length > 0) }];

  visionPages.forEach((page) => {
    parts.push({ text: `\n--- PAGE ${page.pageNumber} IMAGE ---` });
    parts.push(inlineImagePart(page.data, page.mimeType));
  });

  const config: GenerateContentConfig = {
    responseMimeType: "application/json",
    responseSchema: verificationResponseSchema,
    temperature: 0,
    maxOutputTokens: 4096,
  };
  const timeoutMessage = `Second-model verification timed out after ${Math.round(VERIFY_TOTAL_TIMEOUT_MS / 1000)}s`;

  const call = async (model: string, timeoutCapMs: number, attempts: number) => {
    const callDeadlineAt = Math.min(overallDeadlineAt, Date.now() + timeoutCapMs);
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: requestTimeoutMs(callDeadlineAt, GEMINI_REQUEST_TIMEOUT_MS),
      },
    });
    const response = await generateContentWithRetry(
      ai,
      {
        model,
        contents: [{ role: "user", parts }],
        config,
      },
      { attempts, deadlineAt: callDeadlineAt, deadlineMessage: timeoutMessage },
    );
    const text = response.text;
    if (!text) throw new Error("Verifier returned an empty response.");
    const parsed = verificationSchema.safeParse(parseJsonText(text));
    if (!parsed.success) {
      throw new Error(`Verifier response did not match schema: ${parsed.error.message}`);
    }
    const issues = parsed.data.issues.map((issue) => ({
      ...issue,
      number: issue.number.trim(),
    }));
    return {
      model,
      checked: document.questions.length,
      discrepancies: issues.length,
      issues,
    } satisfies VerificationSummary;
  };

  try {
    return await call(VERIFY_MODEL, VERIFY_MODEL_TIMEOUT_MS, 1);
  } catch (error) {
    const remaining = remainingBudgetMs(overallDeadlineAt) ?? 0;
    if (VERIFY_MODEL !== MODEL && remaining > 750) {
      return await call(MODEL, Math.min(VERIFY_MODEL_TIMEOUT_MS, remaining), 2);
    }
    throw error;
  }
}

function heuristicFallback(
  heuristic: ParsedDocument,
  extraWarnings: string[],
  timingsMs: StructureTimings = { structuringMs: 0, verificationMs: 0 },
): StructuredDocument {
  const warnings = [...extraWarnings, ...heuristic.warnings];
  return {
    document: {
      ...heuristic,
      warnings,
    },
    provider: "heuristic",
    warnings,
    timingsMs,
  };
}

/**
 * Use Gemini to structure extracted text plus optional scanned/handwritten page
 * images and diagram images, then run a second-model verification pass. Any
 * failure falls back to the pure heuristic parser when possible.
 */
export async function structureWithGemini(
  pages: PdfPageText[],
  heuristic: ParsedDocument,
  featureInput: Partial<StructureFeatures> = {},
  options: StructureOptions = {},
): Promise<StructuredDocument> {
  const features: StructureFeatures = {
    pageCount: featureInput.pageCount ?? pages.length,
    mode: featureInput.mode ?? "typed",
    visionPages: featureInput.visionPages ?? [],
    diagrams: featureInput.diagrams ?? [],
  };
  const timingsMs: StructureTimings = { structuringMs: 0, verificationMs: 0 };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return heuristicFallback(
      heuristic,
      ["Gemini is not configured. Used the heuristic parser; review questions carefully."],
      timingsMs,
    );
  }

  const bundle = buildStructuringPrompt(pages, heuristic, features);
  const parts = buildStructureParts(bundle, features);

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: requestTimeoutMs(options.deadlineAt, GEMINI_REQUEST_TIMEOUT_MS),
      },
    });
    const config: GenerateContentConfig = {
      responseMimeType: "application/json",
      responseSchema: documentResponseSchema,
      temperature: 0.1,
      maxOutputTokens: 16_384,
    };

    const structureStartedAt = Date.now();
    let response: GenerateContentResponse;
    try {
      response = await generateContentWithRetry(
        ai,
        {
          model: MODEL,
          contents: [{ role: "user", parts }],
          config,
        },
        { deadlineAt: options.deadlineAt },
      );
    } finally {
      timingsMs.structuringMs = Math.round(Date.now() - structureStartedAt);
    }

    const text = response.text;
    if (!text) throw new Error("Gemini returned an empty response.");

    const parsed = aiDocumentSchema.safeParse(parseJsonText(text));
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
    if (bundle.truncated) {
      warnings.push(
        "The PDF was long, so only the first part of the text was sent to Gemini. Check for missing questions.",
      );
    }
    if (bundle.omittedVisionPages > 0) {
      warnings.push(
        `${bundle.omittedVisionPages} scanned/handwritten page(s) were not sent to Gemini because the paper is too long. Check for missing questions.`,
      );
    }
    if (bundle.omittedDiagrams > 0) {
      warnings.push(
        `${bundle.omittedDiagrams} diagram image(s) were not sent to Gemini for matching. Attach any missing figures in review.`,
      );
    }

    const validDiagramKeys = new Set(features.diagrams.map((diagram) => diagram.key));
    const questions = parsed.data.questions.map((question) =>
      normaliseAiQuestion(question, features.pageCount, warnings, validDiagramKeys),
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

    const usedVision = features.visionPages.length > 0;
    warnings.unshift(
      usedVision
        ? `Structured with Gemini from ${features.visionPages.length} vision page(s) of scanned/handwritten content. Verify every question and answer before publishing.`
        : "Structured with Gemini from the PDF text layer. Verify every question and answer before publishing.",
    );

    let document: ParsedDocument = {
      title: parsed.data.title?.trim() || heuristic.title,
      subject: heuristic.subject,
      examType: heuristic.examType,
      durationMinutes: parsed.data.durationMinutes ?? heuristic.durationMinutes,
      questions,
      warnings,
      meta: {
        ...heuristic.meta,
        mode: parsed.data.documentType ?? features.mode,
        structureModel: MODEL,
        tableCount: heuristic.meta?.tableCount ?? 0,
        visualPageCount: features.visionPages.length,
      },
    };

    // Typed papers take the single structuring call fast path; the second-model
    // verification pass is reserved for vision transcription where misread
    // handwriting/scans are the main risk.
    if (questions.length > 0 && features.visionPages.length > 0) {
      const verificationStartedAt = Date.now();
      try {
        await options.onStage?.("verifying");
        const verification = await verifyDocument(pages, document, features, options);
        document = mergeVerification(document, verification);
        document.meta = {
          ...document.meta,
          verifierModel: verification.model,
        };
        if (verification.discrepancies > 0) {
          document.warnings = [
            `Second-model verification (${verification.model}) flagged ${verification.discrepancies} discrepancy${verification.discrepancies === 1 ? "" : "ies"}; those questions need review before publishing.`,
            ...document.warnings,
          ];
        }
      } catch (error) {
        const reason =
          error instanceof InlineBudgetExceededError && /inline/i.test(error.message)
            ? "inline time budget was reached"
            : isTimeoutError(error)
              ? (error instanceof Error ? error.message : "timed out").slice(0, 180)
              : (error instanceof Error ? error.message : "Unknown verifier error").slice(0, 180);
        document.warnings = [
          ...document.warnings,
          `Second-model verification was skipped (${reason}). Review answers carefully.`,
        ];
      } finally {
        timingsMs.verificationMs = Math.round(Date.now() - verificationStartedAt);
      }
    }

    return { document, provider: "gemini", warnings: document.warnings, timingsMs };
  } catch (error) {
    if (error instanceof InlineBudgetExceededError) throw error;
    const message = error instanceof Error ? error.message : "Unknown Gemini error";
    console.error("Gemini structuring failed:", message);
    return heuristicFallback(
      heuristic,
      [
        `Gemini structuring failed (${message.slice(0, 180)}). Used the heuristic parser instead; review carefully.`,
      ],
      timingsMs,
    );
  }
}

export const GEMINI_MODELS = { structure: MODEL, verify: VERIFY_MODEL } as const;
