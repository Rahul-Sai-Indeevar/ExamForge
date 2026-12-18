import { z } from "zod";

export const QUESTION_TYPES = [
  "single_choice",
  "multi_choice",
  "true_false",
  "numeric",
  "short_answer",
] as const;

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const VISIBILITIES = ["private", "unlisted", "public"] as const;

export type EditorQuestionType = (typeof QUESTION_TYPES)[number];
export type EditorDifficulty = (typeof DIFFICULTIES)[number];
export type EditorVisibility = (typeof VISIBILITIES)[number];

const trimString = (max: number) => z.string().trim().max(max);

const optionSchema = z.object({
  label: z.string().trim().min(1).max(8),
  text: trimString(2000).min(1, "Option text is required"),
});

const answerSchema = z.union([
  trimString(500),
  z.array(z.string().trim().max(8)).max(8),
  z.number().finite(),
  z.boolean(),
]);

export const editorSectionSchema = z.object({
  key: z.string().min(1),
  title: trimString(120).min(1, "Section title is required"),
  instructions: trimString(2000).optional().default(""),
  durationMinutes: z.number().int().min(1).max(600).nullable().optional(),
});

export const editorQuestionSchema = z.object({
  key: z.string().min(1),
  sectionKey: z.string().min(1),
  type: z.enum(QUESTION_TYPES),
  prompt: trimString(5000).min(1, "Question text is required"),
  options: z.array(optionSchema).max(8).default([]),
  correctAnswer: answerSchema,
  explanation: trimString(4000).optional().default(""),
  topic: trimString(80).optional().default(""),
  difficulty: z.enum(DIFFICULTIES).default("medium"),
  marks: z.number().min(0.25, "Marks must be at least 0.25").max(100),
  negativeMarks: z.number().min(0).max(100),
  sourcePage: z.number().int().min(1).max(5000).nullable().optional(),
  confidence: z.number().min(0).max(1).nullable().optional(),
  imageUrl: trimString(600).optional().default(""),
});

export const editorSettingsSchema = z.object({
  durationMinutes: z.number().int().min(1).max(600),
  negativeMarking: z.boolean(),
  negativeMarksPerWrong: z.number().min(0).max(100),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
  allowReviewBeforeSubmit: z.boolean(),
  revealAnswers: z.enum(["immediately", "after_deadline", "never"]),
  attemptsAllowed: z.number().int().min(1).max(100).nullable(),
  passPercentage: z.number().min(0).max(100),
  sectionsEnabled: z.boolean(),
  showTimer: z.boolean(),
});

export const editorTestSchema = z
  .object({
    title: trimString(200).min(3, "Give the test a title"),
    description: trimString(2000).optional().default(""),
    examType: trimString(60).optional().default(""),
    subject: trimString(60).optional().default(""),
    difficulty: z.enum(DIFFICULTIES),
    visibility: z.enum(VISIBILITIES),
    rightsAttested: z.boolean().default(false),
    tags: z.array(trimString(40).min(1)).max(10).default([]),
    settings: editorSettingsSchema,
    sections: z.array(editorSectionSchema).min(1, "Add at least one section").max(20),
    questions: z.array(editorQuestionSchema).min(1, "Add at least one question").max(200),
  })
  .superRefine((test, ctx) => {
    const sectionKeys = new Set<string>();

    test.sections.forEach((section, index) => {
      if (sectionKeys.has(section.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sections", index, "key"],
          message: "Duplicate section",
        });
      }
      sectionKeys.add(section.key);
    });

    test.questions.forEach((question, index) => {
      const path = ["questions", index] as const;

      if (!sectionKeys.has(question.sectionKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [...path, "sectionKey"],
          message: "Question points at a missing section",
        });
      }

      if (question.type === "single_choice" || question.type === "true_false") {
        if (question.options.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...path, "options"],
            message: "Add at least two options",
          });
        }

        const labels = question.options.map((option) => option.label);
        if (new Set(labels).size !== labels.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...path, "options"],
            message: "Option labels must be unique",
          });
        }

        const answer = question.correctAnswer;
        if (typeof answer !== "string" || !labels.includes(answer)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...path, "correctAnswer"],
            message: "Choose the correct option",
          });
        }
      }

      if (question.type === "multi_choice") {
        if (question.options.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...path, "options"],
            message: "Add at least two options",
          });
        }

        const labels = question.options.map((option) => option.label);
        const answer = question.correctAnswer;

        if (!Array.isArray(answer) || answer.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...path, "correctAnswer"],
            message: "Choose at least one correct option",
          });
        } else if (answer.some((label) => !labels.includes(label))) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [...path, "correctAnswer"],
            message: "Correct options must exist",
          });
        }
      }

      if (question.type === "numeric" && typeof question.correctAnswer !== "number") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [...path, "correctAnswer"],
          message: "Enter a numeric answer",
        });
      }

      if (
        question.type === "short_answer" &&
        (typeof question.correctAnswer !== "string" || question.correctAnswer.trim().length === 0)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [...path, "correctAnswer"],
          message: "Enter the expected answer",
        });
      }
    });
  });

export type EditorTestInput = z.infer<typeof editorTestSchema>;
export type EditorSection = z.infer<typeof editorSectionSchema>;
export type EditorQuestion = z.infer<typeof editorQuestionSchema>;
export type EditorSettings = z.infer<typeof editorSettingsSchema>;

export interface ActionResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  testId?: string;
  savedAt?: string;
  publishedAt?: string;
}

export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Invalid input.";
  const where = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
  return `${where}${issue.message}`;
}

export function flattenFieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};

  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !result[key]) result[key] = issue.message;
  }

  return result;
}
