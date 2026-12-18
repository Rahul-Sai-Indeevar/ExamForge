import "server-only";

import {
  GoogleGenAI,
  Type,
  type GenerateContentConfig,
  type GenerateContentResponse,
  type Schema,
} from "@google/genai";
import { GenerationError } from "./errors";
import { normaliseGeneratedTest, type GeneratedTestDocument } from "./normalize";
import type { GenerationInput } from "./schema";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_GENERATION_ATTEMPTS = 2;
const GEMINI_REQUEST_TIMEOUT_CAP_MS = 60_000;

function clampTimeout(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = raw ? Number(raw) : Number.NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

const GENERATION_TIMEOUT_MS = clampTimeout(
  process.env.GEMINI_GENERATION_TIMEOUT_MS,
  45_000,
  5_000,
  55_000,
);

export function generationModel(): string {
  return process.env.GEMINI_GENERATION_MODEL?.trim() || process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

const generatedQuestionResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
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
  },
  required: ["type", "prompt", "options", "correctAnswer", "explanation", "topic", "difficulty"],
};

const generatedTestResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    questions: { type: Type.ARRAY, items: generatedQuestionResponseSchema },
  },
  required: ["title", "description", "questions"],
};

function difficultyDistribution(difficulty: GenerationInput["difficulty"]): string {
  switch (difficulty) {
    case "easy":
      return "about 60% easy, 30% medium, 10% hard";
    case "hard":
      return "about 10% easy, 30% medium, 60% hard";
    case "mixed":
      return "roughly evenly mixed across easy, medium and hard";
    default:
      return "about 20% easy, 60% medium, 20% hard";
  }
}

export function buildGenerationPrompt(input: GenerationInput): string {
  const styleRules =
    input.style === "mcq"
      ? [
          "Use type single_choice for every question.",
          "Each question must have exactly four options labelled A, B, C and D, with exactly one correct answer given as that option's label letter.",
          "Write three plausible distractors that reflect common misconceptions rather than obvious filler.",
        ]
      : [
          "Use a mix of question types: include at least one multi_choice, one true_false, one numeric and one short_answer, and make the remaining questions single_choice.",
          "Every single_choice and multi_choice question must have exactly four options labelled A, B, C and D.",
          "For single_choice, set correctAnswer to the single correct label letter.",
          'For multi_choice, set correctAnswer to the correct label letters joined by ", " (for example "A, C"); there must be at least two correct options.',
          'For true_false, set options to exactly [{"label":"true","text":"True"},{"label":"false","text":"False"}] and set correctAnswer to "true" or "false".',
          "For numeric, set options to [] and set correctAnswer to a plain finite number string without units; state the unit in the prompt if needed.",
          "For short_answer, set options to [] and set correctAnswer to a concise expected answer of at most 80 characters; the prompt must ask for a brief answer.",
        ];

  const lines = [
    "Create an original practice exam for ExamForge from the request below. Do not copy existing copyrighted exam questions; write fresh questions.",
    "",
    `Topics or chapter list: ${input.topics}`,
    input.subject ? `Subject: ${input.subject}` : "Subject: infer from the topics if useful",
    input.examType ? `Exam type or level: ${input.examType}` : "",
    `Number of questions: exactly ${input.questionCount}. The questions array MUST contain exactly ${input.questionCount} items.`,
    `Timed duration: ${input.durationMinutes} minutes. Match the reading and calculation load to roughly ${(input.durationMinutes / input.questionCount).toFixed(1)} minutes per question.`,
    `Target difficulty: ${input.difficulty}. Mix the per-question difficulty as ${difficultyDistribution(input.difficulty)}.`,
    input.instructions ? `Extra guidance from the creator: ${input.instructions}` : "",
    "",
    "Question format rules:",
    ...styleRules.map((rule) => `- ${rule}`),
    "",
    "Quality and JSON rules:",
    "- Cover the requested topics; spread questions across the listed topics if several are given.",
    "- Every question must be self-contained, unambiguous and have one defensible answer. Avoid trick wording, double negatives, and options like 'All of the above' or 'None of the above'.",
    "- Set explanation for every question to 1-3 sentences explaining why the answer is correct and, where useful, why a common distractor is wrong. Never leave explanation empty.",
    "- Set topic for every question to a specific subtopic (max 80 characters).",
    "- Set difficulty for every question to easy, medium or hard according to the target mix.",
    "- Do not put question numbers inside prompt; ordering is handled by the array.",
    "- Return only the JSON object matching the response schema. Keep title under 120 characters and description to 1-2 sentences.",
  ];

  return lines.filter((line) => line !== "").join("\n");
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function remainingMs(deadlineAt: number): number {
  return deadlineAt - Date.now();
}

function isTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  const message = "message" in error ? String(error.message) : "";
  return /timeout|abort/i.test(name) || /timed?\s*out|aborted/i.test(message);
}

function isTransientError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : JSON.stringify(error);
  return /\b(?:429|500|502|503|504|UNAVAILABLE|RESOURCE_EXHAUSTED|INTERNAL|high demand)\b|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up|fetch failed/i.test(
    text,
  );
}

function isRateLimitedError(error: unknown): boolean {
  const text = error instanceof Error ? error.message : JSON.stringify(error);
  return /\b(?:429|RESOURCE_EXHAUSTED)\b|quota/i.test(text);
}

function timeoutError(): GenerationError {
  return new GenerationError(
    "timeout",
    `Gemini generation exceeded the ${Math.round(GENERATION_TIMEOUT_MS / 1000)}s time limit.`,
  );
}

function extractJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  if (!cleaned) {
    throw new GenerationError("invalid_response", "Gemini returned an empty response.");
  }
  try {
    return JSON.parse(cleaned);
  } catch (error) {
    throw new GenerationError("invalid_response", "Gemini returned text that was not valid JSON.", {
      cause: error,
    });
  }
}

export interface GenerationResult {
  document: GeneratedTestDocument;
  provider: "gemini";
  model: string;
  timingsMs: number;
}

/**
 * Generate a complete practice test with one bounded Gemini request.
 * Transient capacity errors get one quick retry; schema and content
 * validation happen after the call so malformed output is never saved.
 */
export async function generateTestWithGemini(input: GenerationInput): Promise<GenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GenerationError(
      "not_configured",
      "AI generation is not configured on this server. Add GEMINI_API_KEY and try again.",
    );
  }

  const model = generationModel();
  const startedAt = Date.now();
  const deadlineAt = startedAt + GENERATION_TIMEOUT_MS;
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: Math.min(GEMINI_REQUEST_TIMEOUT_CAP_MS, GENERATION_TIMEOUT_MS),
    },
  });
  const config: GenerateContentConfig = {
    responseMimeType: "application/json",
    responseSchema: generatedTestResponseSchema,
    temperature: 0.6,
    maxOutputTokens: 16_384,
  };
  const prompt = buildGenerationPrompt(input);

  let lastError: unknown;
  let response: GenerateContentResponse | null = null;

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const remaining = remainingMs(deadlineAt);
    if (remaining <= 1_000) throw timeoutError();

    try {
      response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          ...config,
          httpOptions: { timeout: Math.min(GEMINI_REQUEST_TIMEOUT_CAP_MS, remaining) },
        },
      });
      break;
    } catch (error) {
      lastError = error;
      if (isTimeoutError(error) || remainingMs(deadlineAt) <= 1_000) throw timeoutError();
      if (attempt >= MAX_GENERATION_ATTEMPTS - 1 || !isTransientError(error)) break;

      const delay = 1_500 * (attempt + 1);
      if (remainingMs(deadlineAt) <= delay + 750) throw timeoutError();
      await wait(delay);
    }
  }

  if (!response) {
    if (isTimeoutError(lastError)) throw timeoutError();
    if (isRateLimitedError(lastError)) {
      throw new GenerationError(
        "rate_limited",
        "Gemini's free tier is rate-limited right now. Wait a minute and try again.",
        { cause: lastError },
      );
    }
    if (isTransientError(lastError)) {
      throw new GenerationError(
        "unavailable",
        "Gemini is temporarily unavailable. Please try again shortly.",
        { cause: lastError },
      );
    }
    throw new GenerationError("unavailable", "AI generation failed. Please try again.", {
      cause: lastError,
    });
  }

  const text = response.text;
  if (!text) {
    throw new GenerationError("invalid_response", "Gemini returned an empty response.");
  }

  const document = normaliseGeneratedTest(extractJson(text), input);
  return { document, provider: "gemini", model, timingsMs: Date.now() - startedAt };
}
