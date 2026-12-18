import { describe, expect, it } from "vitest";
import { evaluateReviewGate, mergeVerification, reviewGateError } from "./ingestion";
import type { ParsedDocument } from "./types";

const baseDocument: ParsedDocument = {
  title: "Physics",
  questions: [
    {
      number: "1",
      type: "single_choice",
      prompt: "Unit of force?",
      options: [
        { label: "A", text: "Joule" },
        { label: "B", text: "Newton" },
      ],
      correctLabels: ["B"],
      correctAnswer: "B",
      marks: 1,
      confidence: 0.88,
      sourcePage: 1,
    },
  ],
  warnings: [],
};

describe("evaluateReviewGate", () => {
  it("requires review for confidence below the threshold", () => {
    const gate = evaluateReviewGate([
      { key: "a", confidence: 0.9 },
      { key: "b", confidence: 0.4 },
      { key: "c", confidence: null },
    ]);

    expect(gate.requiresReview).toBe(true);
    expect(gate.lowConfidence).toHaveLength(1);
    expect(gate.lowConfidence[0]?.key).toBe("b");
    expect(reviewGateError([{ key: "b", confidence: 0.4 }])).toMatch(/low-confidence/);
  });

  it("allows confirmed or manual questions", () => {
    expect(evaluateReviewGate([{ confidence: null }, { confidence: 0.8 }]).requiresReview).toBe(
      false,
    );
  });
});

describe("mergeVerification", () => {
  it("lowers confidence and adds warnings without overwriting answers", () => {
    const merged = mergeVerification(baseDocument, {
      model: "verifier",
      checked: 1,
      discrepancies: 1,
      issues: [
        {
          number: "1",
          kind: "answer_mismatch",
          severity: "error",
          message: "The text marks option C as correct.",
          suggestedAnswer: "C",
        },
      ],
    });

    expect(merged.questions[0]!.correctAnswer).toBe("B");
    expect(merged.questions[0]!.confidence).toBeLessThanOrEqual(0.4);
    expect(merged.warnings[0]).toMatch(/Verification \(Q1\)/);
    expect(merged.warnings[0]).toMatch(/Verifier suggests "C"/);
    expect(merged.meta?.verification?.discrepancies).toBe(1);
  });

  it("keeps confident questions untouched when verification is clean", () => {
    const merged = mergeVerification(baseDocument, {
      model: "verifier",
      checked: 1,
      discrepancies: 0,
      issues: [],
    });

    expect(merged.questions[0]!.confidence).toBe(0.88);
    expect(merged.warnings).toEqual([]);
  });
});
