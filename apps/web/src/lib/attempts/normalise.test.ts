import { describe, expect, it } from "vitest";
import type { Question } from "@examforge/core";
import { normaliseResponse } from "./normalise";

function question(overrides: Partial<Question>): Question {
  return {
    id: "q1",
    type: "single_choice",
    prompt: "Question",
    options: [
      { label: "A", text: "Alpha" },
      { label: "B", text: "Beta" },
    ],
    correctAnswer: "A",
    marks: 1,
    ...overrides,
  };
}

describe("normaliseResponse", () => {
  it("accepts a valid single-choice label", () => {
    expect(normaliseResponse(question({}), "B")).toBe("B");
  });

  it("normalises label casing and rejects unknown labels", () => {
    expect(normaliseResponse(question({}), "b")).toBe("B");
    expect(normaliseResponse(question({}), "Z")).toBeUndefined();
  });

  it("treats an empty single-choice response as cleared", () => {
    expect(normaliseResponse(question({}), "")).toBeNull();
    expect(normaliseResponse(question({}), null)).toBeNull();
  });

  it("dedupes and filters multi-choice labels", () => {
    const multi = question({ type: "multi_choice", correctAnswer: ["A"] });
    expect(normaliseResponse(multi, ["a", "B", "B", "Z"])).toEqual(["A", "B"]);
    expect(normaliseResponse(multi, ["Z"])).toBeNull();
    expect(normaliseResponse(multi, "A")).toBeUndefined();
  });

  it("only accepts finite numbers for numeric questions", () => {
    const numeric = question({ type: "numeric", options: [], correctAnswer: 4 });
    expect(normaliseResponse(numeric, 4)).toBe(4);
    expect(normaliseResponse(numeric, "4")).toBeUndefined();
    expect(normaliseResponse(numeric, Number.NaN)).toBeUndefined();
  });

  it("trims short answers and caps their length", () => {
    const short = question({ type: "short_answer", options: [], correctAnswer: "4" });
    expect(normaliseResponse(short, "  four  ")).toBe("four");
    expect(normaliseResponse(short, "   ")).toBeNull();
    expect(normaliseResponse(short, 4)).toBeUndefined();

    const long = "x".repeat(900);
    expect(normaliseResponse(short, long)).toHaveLength(500);
  });

  it("validates true/false labels", () => {
    const trueFalse = question({
      type: "true_false",
      options: [
        { label: "true", text: "True" },
        { label: "false", text: "False" },
      ],
      correctAnswer: "true",
    });
    expect(normaliseResponse(trueFalse, "TRUE")).toBe("true");
    expect(normaliseResponse(trueFalse, "maybe")).toBeUndefined();
  });
});
