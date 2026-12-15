import { describe, expect, it } from "vitest";
import { createDefaultTest } from "./test-defaults";
import { editorTestSchema, type EditorQuestion, type EditorTestInput } from "./test-schema";

function validInput(): EditorTestInput {
  const input = createDefaultTest("Physics sample paper");

  const question = input.questions[0];
  if (!question) throw new Error("Default test is missing a question");

  question.prompt = "What is 2 + 2?";
  question.options = [
    { label: "A", text: "4" },
    { label: "B", text: "5" },
    { label: "C", text: "6" },
    { label: "D", text: "7" },
  ];
  question.correctAnswer = "A";

  return input;
}

function firstQuestion(input: EditorTestInput): EditorQuestion {
  const question = input.questions[0];
  if (!question) throw new Error("Expected a question");
  return question;
}

describe("editorTestSchema", () => {
  it("accepts a complete single-choice question", () => {
    expect(editorTestSchema.safeParse(validInput()).success).toBe(true);
  });

  it("requires a title and at least one question", () => {
    const noTitle = validInput();
    noTitle.title = "";
    expect(editorTestSchema.safeParse(noTitle).success).toBe(false);

    const noQuestions = validInput();
    noQuestions.questions = [];
    expect(editorTestSchema.safeParse(noQuestions).success).toBe(false);
  });

  it("rejects blank option text and option labels outside the answer key", () => {
    const blankOption = validInput();
    const blankQuestion = firstQuestion(blankOption);
    blankQuestion.options[1] = { label: "B", text: " " };
    expect(editorTestSchema.safeParse(blankOption).success).toBe(false);

    const missingAnswer = validInput();
    firstQuestion(missingAnswer).correctAnswer = "Z";
    expect(editorTestSchema.safeParse(missingAnswer).success).toBe(false);
  });

  it("requires unique option labels", () => {
    const input = validInput();
    const question = firstQuestion(input);
    question.options = [
      { label: "A", text: "4" },
      { label: "A", text: "5" },
    ];
    question.correctAnswer = "A";

    const result = editorTestSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message.includes("unique"))).toBe(true);
    }
  });

  it("validates multi-choice answers as a non-empty label array", () => {
    const input = validInput();
    const question = firstQuestion(input);
    question.type = "multi_choice";
    question.correctAnswer = [];
    expect(editorTestSchema.safeParse(input).success).toBe(false);

    question.correctAnswer = ["A", "C"];
    expect(editorTestSchema.safeParse(input).success).toBe(true);

    question.correctAnswer = ["A", "Z"];
    expect(editorTestSchema.safeParse(input).success).toBe(false);
  });

  it("validates numeric and short-answer keys", () => {
    const numeric = validInput();
    const numericQuestion = firstQuestion(numeric);
    numericQuestion.type = "numeric";
    numericQuestion.options = [];
    numericQuestion.correctAnswer = "4";
    expect(editorTestSchema.safeParse(numeric).success).toBe(false);
    numericQuestion.correctAnswer = 4;
    expect(editorTestSchema.safeParse(numeric).success).toBe(true);

    const short = validInput();
    const shortQuestion = firstQuestion(short);
    shortQuestion.type = "short_answer";
    shortQuestion.options = [];
    shortQuestion.correctAnswer = "";
    expect(editorTestSchema.safeParse(short).success).toBe(false);
    shortQuestion.correctAnswer = "four";
    expect(editorTestSchema.safeParse(short).success).toBe(true);
  });

  it("rejects questions pointing at a missing section", () => {
    const input = validInput();
    firstQuestion(input).sectionKey = "missing";
    expect(editorTestSchema.safeParse(input).success).toBe(false);
  });

  it("rejects duplicate section keys", () => {
    const input = validInput();
    input.sections.push({ ...input.sections[0]! });
    expect(editorTestSchema.safeParse(input).success).toBe(false);
  });
});
