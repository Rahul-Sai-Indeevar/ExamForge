import { describe, expect, it } from "vitest";
import { gradeAttempt } from "./scoring";
import type { Question } from "./types";

const single = (overrides: Partial<Question> = {}): Question => ({
  id: "q1",
  type: "single_choice",
  prompt: "Pick one",
  options: [
    { label: "A", text: "First" },
    { label: "B", text: "Second" },
  ],
  correctAnswer: "B",
  marks: 4,
  negativeMarks: 1,
  ...overrides,
});

describe("gradeAttempt — single choice", () => {
  it("awards full marks for a correct answer", () => {
    const result = gradeAttempt({
      questions: [single()],
      answers: [{ questionId: "q1", response: "B" }],
    });

    expect(result.totalMarks).toBe(4);
    expect(result.maxMarks).toBe(4);
    expect(result.correctCount).toBe(1);
    expect(result.percentage).toBe(100);
  });

  it("applies negative marks for a wrong answer", () => {
    const result = gradeAttempt({
      questions: [single()],
      answers: [{ questionId: "q1", response: "A" }],
    });

    expect(result.totalMarks).toBe(-1);
    expect(result.wrongCount).toBe(1);
    expect(result.percentage).toBe(-25);
  });

  it("awards zero for an unanswered question", () => {
    const result = gradeAttempt({ questions: [single()], answers: [] });

    expect(result.totalMarks).toBe(0);
    expect(result.unansweredCount).toBe(1);
    expect(result.attemptedCount).toBe(0);
    expect(result.accuracy).toBe(0);
  });

  it("treats blank strings and empty arrays as unanswered", () => {
    const result = gradeAttempt({
      questions: [single(), single({ id: "q2" })],
      answers: [
        { questionId: "q1", response: "   " },
        { questionId: "q2", response: [] },
      ],
    });

    expect(result.unansweredCount).toBe(2);
    expect(result.wrongCount).toBe(0);
  });
});

describe("gradeAttempt — multi select", () => {
  const multi = (): Question => ({
    id: "m1",
    type: "multi_choice",
    prompt: "Pick all",
    options: [
      { label: "A", text: "One" },
      { label: "B", text: "Two" },
      { label: "C", text: "Three" },
      { label: "D", text: "Four" },
    ],
    correctAnswer: ["A", "C"],
    marks: 4,
    negativeMarks: 1,
  });

  it("requires an exact set by default", () => {
    const result = gradeAttempt({
      questions: [multi()],
      answers: [{ questionId: "m1", response: ["A"] }],
    });

    expect(result.results[0]?.status).toBe("incorrect");
    expect(result.totalMarks).toBe(-1);
  });

  it("ignores order and casing", () => {
    const result = gradeAttempt({
      questions: [multi()],
      answers: [{ questionId: "m1", response: ["c", "a"] }],
    });

    expect(result.results[0]?.status).toBe("correct");
    expect(result.totalMarks).toBe(4);
  });

  it("supports proportional partial credit", () => {
    const result = gradeAttempt({
      questions: [multi()],
      answers: [{ questionId: "m1", response: ["A"] }],
      partialCreditMultiSelect: true,
    });

    expect(result.results[0]?.status).toBe("incorrect");
    expect(result.totalMarks).toBe(2);
  });

  it("floors partial credit at zero when wrong picks dominate", () => {
    const result = gradeAttempt({
      questions: [multi()],
      answers: [{ questionId: "m1", response: ["B", "D"] }],
      partialCreditMultiSelect: true,
    });

    expect(result.totalMarks).toBe(0);
  });
});

describe("gradeAttempt — numeric", () => {
  const numeric = (overrides: Partial<Question> = {}): Question => ({
    id: "n1",
    type: "numeric",
    prompt: "Value of g",
    correctAnswer: 9.8,
    marks: 2,
    ...overrides,
  });

  it("accepts an exact match and comma-formatted input", () => {
    const result = gradeAttempt({
      questions: [numeric({ correctAnswer: 1000 })],
      answers: [{ questionId: "n1", response: "1,000" }],
    });

    expect(result.results[0]?.status).toBe("correct");
    expect(result.totalMarks).toBe(2);
  });

  it("honours per-question tolerance", () => {
    const result = gradeAttempt({
      questions: [numeric({ tolerance: 0.1 })],
      answers: [{ questionId: "n1", response: 9.85 }],
    });

    expect(result.results[0]?.status).toBe("correct");
  });

  it("falls back to the global tolerance", () => {
    const result = gradeAttempt({
      questions: [numeric()],
      answers: [{ questionId: "n1", response: 9.75 }],
      numericTolerance: 0.1,
    });

    expect(result.results[0]?.status).toBe("correct");
  });
});

describe("gradeAttempt — breakdowns and totals", () => {
  const questions: Question[] = [
    {
      id: "q1",
      type: "single_choice",
      prompt: "Physics 1",
      correctAnswer: "A",
      marks: 4,
      negativeMarks: 1,
      topic: "Kinematics",
      difficulty: "easy",
      sectionId: "s1",
    },
    {
      id: "q2",
      type: "single_choice",
      prompt: "Physics 2",
      correctAnswer: "B",
      marks: 4,
      negativeMarks: 1,
      topic: "Kinematics",
      difficulty: "medium",
      sectionId: "s1",
    },
    {
      id: "q3",
      type: "numeric",
      prompt: "Chemistry 1",
      correctAnswer: 5,
      marks: 2,
      topic: "Stoichiometry",
      difficulty: "hard",
      sectionId: "s2",
    },
  ];

  it("aggregates totals, accuracy and percentage", () => {
    const result = gradeAttempt({
      questions,
      answers: [
        { questionId: "q1", response: "A" },
        { questionId: "q2", response: "C" },
        { questionId: "q3", response: "5" },
      ],
    });

    expect(result.correctCount).toBe(2);
    expect(result.wrongCount).toBe(1);
    expect(result.unansweredCount).toBe(0);
    expect(result.attemptedCount).toBe(3);
    expect(result.totalMarks).toBe(5);
    expect(result.maxMarks).toBe(10);
    expect(result.percentage).toBe(50);
    expect(result.accuracy).toBe(66.67);
  });

  it("groups marks by section, topic, difficulty and type", () => {
    const result = gradeAttempt({
      questions,
      answers: [
        { questionId: "q1", response: "A" },
        { questionId: "q2", response: "C" },
      ],
    });

    const sectionOne = result.bySection.find((row) => row.key === "s1");
    expect(sectionOne).toMatchObject({
      questionCount: 2,
      correct: 1,
      incorrect: 1,
      marks: 3,
      maxMarks: 8,
    });

    const kinematics = result.byTopic.find((row) => row.key === "Kinematics");
    expect(kinematics?.marks).toBe(3);

    const numericRow = result.byType.find((row) => row.key === "numeric");
    expect(numericRow?.unanswered).toBe(1);

    expect(result.byDifficulty.map((row) => row.key).sort()).toEqual(["easy", "hard", "medium"]);
  });

  it("never divides by zero for an empty test", () => {
    const result = gradeAttempt({ questions: [], answers: [] });

    expect(result.percentage).toBe(0);
    expect(result.accuracy).toBe(0);
    expect(result.bySection).toEqual([]);
  });

  it("ignores answers for questions that are not in the test", () => {
    const result = gradeAttempt({
      questions: [single({ id: "known" })],
      answers: [{ questionId: "ghost", response: "A" }],
    });

    expect(result.unansweredCount).toBe(1);
    expect(result.totalMarks).toBe(0);
  });
});
