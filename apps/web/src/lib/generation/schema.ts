import { z } from "zod";

export const GENERATION_DIFFICULTIES = ["easy", "medium", "hard", "mixed"] as const;
export const GENERATION_STYLES = ["mcq", "mixed"] as const;

export const MIN_GENERATED_QUESTIONS = 5;
export const MAX_GENERATED_QUESTIONS = 30;
export const MIN_GENERATION_DURATION = 5;
export const MAX_GENERATION_DURATION = 300;

export type GenerationDifficulty = (typeof GENERATION_DIFFICULTIES)[number];
export type GenerationStyle = (typeof GENERATION_STYLES)[number];

export const generationInputSchema = z.object({
  topics: z
    .string()
    .trim()
    .min(3, "Enter a topic, chapter or short list of topics")
    .max(500, "Keep the topic list under 500 characters"),
  subject: z.string().trim().max(60, "Keep the subject under 60 characters").optional().default(""),
  examType: z
    .string()
    .trim()
    .max(60, "Keep the exam type under 60 characters")
    .optional()
    .default(""),
  difficulty: z.enum(GENERATION_DIFFICULTIES).default("medium"),
  questionCount: z.coerce
    .number()
    .int("Choose a whole number of questions")
    .min(MIN_GENERATED_QUESTIONS, `Generate at least ${MIN_GENERATED_QUESTIONS} questions`)
    .max(MAX_GENERATED_QUESTIONS, `Generate at most ${MAX_GENERATED_QUESTIONS} questions`)
    .default(20),
  durationMinutes: z.coerce
    .number()
    .int("Choose a whole number of minutes")
    .min(MIN_GENERATION_DURATION, `Duration must be at least ${MIN_GENERATION_DURATION} minutes`)
    .max(MAX_GENERATION_DURATION, `Duration must be at most ${MAX_GENERATION_DURATION} minutes`)
    .default(30),
  style: z.enum(GENERATION_STYLES).default("mcq"),
  instructions: z
    .string()
    .trim()
    .max(500, "Keep extra guidance under 500 characters")
    .optional()
    .default(""),
});

export type GenerationInput = z.infer<typeof generationInputSchema>;

export interface GenerationQuotaInfo {
  limit: number;
  used: number;
  remaining: number;
  /** ISO timestamp for the next UTC midnight, when the daily allowance resets. */
  resetsAt: string;
}

export interface GenerationActionResult {
  ok: boolean;
  error?: string;
  testId?: string;
  quota?: GenerationQuotaInfo;
}
