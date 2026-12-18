import { describe, expect, it } from "vitest";
import { aggregateEval, evaluateCase } from "./eval";
import type { ParsedQuestion } from "./types";

const actual: ParsedQuestion[] = [
  {
    number: "1",
    type: "single_choice",
    prompt: "What is the SI unit of force?",
    options: [
      { label: "A", text: "Joule" },
      { label: "B", text: "Newton" },
      { label: "C", text: "Watt" },
      { label: "D", text: "Pascal" },
    ],
    correctLabels: ["B"],
    correctAnswer: "B",
    marks: 1,
    confidence: 0.9,
    sourcePage: 1,
  },
  {
    number: "2",
    type: "numeric",
    prompt: "Value of g?",
    options: [],
    correctLabels: [],
    correctAnswer: 9.8,
    marks: 1,
    confidence: 0.9,
    sourcePage: 1,
  },
];

describe("evaluateCase", () => {
  it("computes recall, precision, F1, answer accuracy and edit-rate proxy", () => {
    const result = evaluateCase(
      {
        id: "physics-1",
        category: "typed",
        expected: [
          {
            number: "1",
            type: "single_choice",
            answer: "B",
            promptContains: "unit of force",
            optionLabels: ["A", "B", "C", "D"],
          },
          { number: "2", type: "numeric", answer: 9.8, promptContains: "Value of g" },
          { number: "3", type: "short_answer", answer: "inertia" },
        ],
      },
      actual,
    );

    expect(result.expectedCount).toBe(3);
    expect(result.actualCount).toBe(2);
    expect(result.matchedCount).toBe(2);
    expect(result.answerKeyCorrect).toBe(2);
    expect(result.questionRecall).toBeCloseTo(2 / 3);
    expect(result.questionPrecision).toBe(1);
    expect(result.answerKeyAccuracy).toBeCloseTo(2 / 3);
    expect(result.editRateProxy).toBeCloseTo(1 / 3);
    expect(result.details.find((detail) => detail.number === "3")?.issue).toBe("question missing");
  });

  it("aggregates by category", () => {
    const first = evaluateCase(
      { id: "a", category: "typed", expected: [{ number: "1", answer: "B" }] },
      [actual[0]!],
    );
    const second = evaluateCase(
      { id: "b", category: "two-column", expected: [{ number: "2", answer: 9.8 }] },
      [actual[1]!],
    );
    const summary = aggregateEval([first, second]);

    expect(summary.cases).toBe(2);
    expect(summary.answerKeyAccuracy).toBe(1);
    expect(summary.editRateProxy).toBe(0);
    expect(summary.byCategory.typed!.cases).toBe(1);
    expect(summary.byCategory["two-column"]!.cases).toBe(1);
  });
});
