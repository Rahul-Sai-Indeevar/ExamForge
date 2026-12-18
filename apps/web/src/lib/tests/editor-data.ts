import "server-only";

import type { EditorQuestion, EditorTestInput } from "../test-schema";
import type { QuestionRow, SectionRow, TestRow } from "./queries";

function toDifficulty(value: string): EditorQuestion["difficulty"] {
  return value === "easy" || value === "hard" ? value : "medium";
}

export function toEditorInput(
  test: TestRow,
  sections: SectionRow[],
  questions: QuestionRow[],
): EditorTestInput {
  const sectionList =
    sections.length > 0
      ? sections
      : [
          {
            id: "section-1",
            versionId: "",
            title: "Section 1",
            instructions: null,
            orderIndex: 0,
            durationMinutes: null,
            marksPerQuestion: null,
            createdAt: new Date(),
          } satisfies SectionRow,
        ];

  const firstSectionId = sectionList[0]?.id ?? "section-1";
  const sectionIds = new Set(sectionList.map((section) => section.id));

  return {
    title: test.title,
    description: test.description ?? "",
    examType: test.examType ?? "",
    subject: test.subject ?? "",
    difficulty: toDifficulty(test.difficulty),
    visibility: test.visibility,
    rightsAttested: Boolean(test.rightsAttestedAt),
    tags: test.tags,
    settings: test.settings,
    sections: sectionList.map((section) => ({
      key: section.id,
      title: section.title,
      instructions: section.instructions ?? "",
      durationMinutes: section.durationMinutes,
    })),
    questions: questions.map((question) => ({
      key: question.id,
      sectionKey:
        question.sectionId && sectionIds.has(question.sectionId)
          ? question.sectionId
          : firstSectionId,
      type: question.type,
      prompt: question.prompt,
      options: question.options.map((option) => ({ label: option.label, text: option.text })),
      correctAnswer: question.correctAnswer,
      explanation: question.explanation ?? "",
      topic: question.topic ?? "",
      difficulty: toDifficulty(question.difficulty),
      marks: question.marks,
      negativeMarks: question.negativeMarks,
      sourcePage: question.sourcePage,
      confidence: question.confidence,
      imageUrl: question.imageUrl ?? "",
    })),
  };
}
