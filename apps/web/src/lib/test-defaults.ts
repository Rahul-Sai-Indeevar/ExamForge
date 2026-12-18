import { DEFAULT_TEST_SETTINGS, type TestSettings } from "@examforge/core";
import type { EditorTestInput } from "./test-schema";

export function newKey(): string {
  return crypto.randomUUID();
}

export const DEFAULT_SETTINGS: TestSettings = { ...DEFAULT_TEST_SETTINGS };

export function createDefaultQuestion(sectionKey: string) {
  return {
    key: newKey(),
    sectionKey,
    type: "single_choice" as const,
    prompt: "",
    options: [
      { label: "A", text: "" },
      { label: "B", text: "" },
      { label: "C", text: "" },
      { label: "D", text: "" },
    ],
    correctAnswer: "",
    explanation: "",
    topic: "",
    difficulty: "medium" as const,
    marks: 1,
    negativeMarks: 0,
    sourcePage: null,
    confidence: null,
    imageUrl: "",
  };
}

export function createDefaultTest(title = "Untitled test"): EditorTestInput {
  const section = {
    key: newKey(),
    title: "Section 1",
    instructions: "",
    durationMinutes: null,
  };

  return {
    title,
    description: "",
    examType: "",
    subject: "",
    difficulty: "medium",
    visibility: "private",
    rightsAttested: false,
    tags: [],
    settings: { ...DEFAULT_TEST_SETTINGS },
    sections: [section],
    questions: [createDefaultQuestion(section.key)],
  };
}
