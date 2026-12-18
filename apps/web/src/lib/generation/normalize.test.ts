import { describe, expect, it } from "vitest";
import { GenerationError } from "./errors";
import { normaliseGeneratedTest } from "./normalize";
import { generationInputSchema, type GenerationInput } from "./schema";

const OPTIONS = [
  { label: "A", text: "Option A" },
  { label: "B", text: "Option B" },
  { label: "C", text: "Option C" },
  { label: "D", text: "Option D" },
];

function makeInput(overrides: Partial<GenerationInput> = {}): GenerationInput {
  return generationInputSchema.parse({
    topics: "Photosynthesis",
    difficulty: "medium",
    questionCount: 5,
    durationMinutes: 30,
    style: "mcq",
    ...overrides,
  });
}

function mcq(index: number) {
  return {
    type: "single_choice",
    prompt: `Generated question ${index + 1}?`,
    options: OPTIONS,
    correctAnswer: "B",
    explanation: "B is right because it satisfies the condition.",
    topic: "Light reactions",
    difficulty: "medium",
  };
}

function generateRaw(count: number) {
  return {
    title: "Photosynthesis practice",
    description: "A generated practice test.",
    questions: Array.from({ length: count }, (_, index) => mcq(index)),
  };
}

describe("normaliseGeneratedTest", () => {
  it("normalises an MCQ-only test with one mark per question", () => {
    const result = normaliseGeneratedTest(generateRaw(5), makeInput());

    expect(result.title).toBe("Photosynthesis practice");
    expect(result.questions).toHaveLength(5);
    expect(result.questions[0]).toMatchObject({
      type: "single_choice",
      correctAnswer: "B",
      options: OPTIONS,
      marks: 1,
      topic: "Light reactions",
      difficulty: "medium",
    });
  });

  it("accepts answer text, shorthand letters and lower-case option labels", () => {
    const raw = generateRaw(5);
    raw.questions[0] = {
      ...raw.questions[0]!,
      options: OPTIONS.map((option) => ({ ...option, label: option.label.toLowerCase() })),
      correctAnswer: "option c",
    };
    raw.questions[1] = { ...raw.questions[1]!, correctAnswer: "Option A" };

    const result = normaliseGeneratedTest(raw, makeInput());

    expect(result.questions[0]?.correctAnswer).toBe("C");
    expect(result.questions[0]?.options.map((option) => option.label)).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
    expect(result.questions[1]?.correctAnswer).toBe("A");
  });

  it("normalises every mixed question type and answer format", () => {
    const raw = generateRaw(5);
    raw.questions = [
      mcq(0),
      { ...mcq(1), type: "multi_choice", correctAnswer: "A, C" },
      { ...mcq(2), type: "true_false", correctAnswer: "Yes" },
      { ...mcq(3), type: "numeric", options: [], correctAnswer: "1,250.5" },
      { ...mcq(4), type: "short_answer", options: [], correctAnswer: "  Carbon dioxide  " },
    ];

    const result = normaliseGeneratedTest(raw, makeInput({ style: "mixed" }));

    expect(result.questions[1]).toMatchObject({ type: "multi_choice", correctAnswer: ["A", "C"] });
    expect(result.questions[2]).toMatchObject({
      type: "true_false",
      correctAnswer: "true",
      options: [
        { label: "true", text: "True" },
        { label: "false", text: "False" },
      ],
    });
    expect(result.questions[3]).toMatchObject({
      type: "numeric",
      correctAnswer: 1250.5,
      options: [],
    });
    expect(result.questions[4]).toMatchObject({
      type: "short_answer",
      correctAnswer: "Carbon dioxide",
      options: [],
    });
  });

  it("rejects a question count mismatch", () => {
    expect(() => normaliseGeneratedTest(generateRaw(4), makeInput())).toThrowError(
      /Expected 5 generated questions/,
    );
  });

  it("enforces MCQ-only style for single_choice requests", () => {
    const raw = generateRaw(5);
    raw.questions[0] = { ...raw.questions[0]!, type: "true_false" };

    expect(() => normaliseGeneratedTest(raw, makeInput())).toThrow(GenerationError);
    expect(() => normaliseGeneratedTest(raw, makeInput())).toThrowError(/single-choice/);
  });

  it("rejects malformed answer keys, option sets, explanations and numeric answers", () => {
    const badAnswer = generateRaw(5);
    badAnswer.questions[0] = { ...badAnswer.questions[0]!, correctAnswer: "E" };
    expect(() => normaliseGeneratedTest(badAnswer, makeInput())).toThrowError(/does not match/);

    const badOptions = generateRaw(5);
    badOptions.questions[0] = { ...badOptions.questions[0]!, options: OPTIONS.slice(0, 3) };
    expect(() => normaliseGeneratedTest(badOptions, makeInput())).toThrowError(/four options/);

    const missingExplanation = generateRaw(5);
    missingExplanation.questions[0] = { ...missingExplanation.questions[0]!, explanation: " " };
    expect(() => normaliseGeneratedTest(missingExplanation, makeInput())).toThrowError(
      /missing an explanation/,
    );

    const badNumeric = generateRaw(5);
    badNumeric.questions[0] = {
      ...badNumeric.questions[0]!,
      type: "numeric",
      options: [],
      correctAnswer: "twelve",
    };
    expect(() => normaliseGeneratedTest(badNumeric, makeInput({ style: "mixed" }))).toThrowError(
      /not a finite number/,
    );
  });

  it("fills a missing title and question topic from the requested topics", () => {
    const raw = generateRaw(5);
    raw.title = " ";
    raw.questions[0] = { ...raw.questions[0]!, topic: "" };

    const result = normaliseGeneratedTest(raw, makeInput({ topics: "Cell division, mitosis" }));

    expect(result.title).toBe("Practice test: Cell division, mitosis");
    expect(result.questions[0]?.topic).toBe("Cell division");
  });
});

describe("generationInputSchema", () => {
  it("applies defaults and rejects out-of-range requests", () => {
    const parsed = generationInputSchema.parse({ topics: "Thermodynamics" });
    expect(parsed).toMatchObject({
      topics: "Thermodynamics",
      difficulty: "medium",
      questionCount: 20,
      durationMinutes: 30,
      style: "mcq",
    });

    expect(
      generationInputSchema.safeParse({ topics: "Thermodynamics", questionCount: 31 }).success,
    ).toBe(false);
    expect(
      generationInputSchema.safeParse({ topics: "Thermodynamics", durationMinutes: 4 }).success,
    ).toBe(false);
    expect(generationInputSchema.safeParse({ topics: "  " }).success).toBe(false);
  });
});
