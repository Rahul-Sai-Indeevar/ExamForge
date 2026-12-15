import { describe, expect, it } from "vitest";
import { parsePdfText } from "./parsing";

const paper = `CBSE Sample Paper
Subject: Physics
Time: 90 minutes

SECTION A

1. What is the SI unit of force?
(A) Joule
(B) Newton
(C) Watt
(D) Pascal

2. Which of the following are scalars? [2 marks]
A. Speed
B. Velocity
C. Mass
D. Acceleration

3) The value of g is approximately
(a) 9.8 m/s^2
(b) 8.9 m/s^2
(c) 10.8 m/s^2
(d) 7.8 m/s^2

4. 2 + 2 = ?

5. Explain Newton's first law.

Answer Key
1. B
2. A, C
3. (a)
4. 4
5. inertia`;

describe("parsePdfText", () => {
  it("segments numbered questions, options, marks and the answer key", () => {
    const document = parsePdfText([{ pageNumber: 1, text: paper }]);

    expect(document.title).toBe("CBSE Sample Paper");
    expect(document.durationMinutes).toBe(90);
    expect(document.questions).toHaveLength(5);

    const first = document.questions[0]!;
    const second = document.questions[1]!;
    const third = document.questions[2]!;
    const fourth = document.questions[3]!;
    const fifth = document.questions[4]!;

    expect(first.prompt).toBe("What is the SI unit of force?");
    expect(first.options.map((option) => option.label)).toEqual(["A", "B", "C", "D"]);
    expect(first.options[1]!.text).toBe("Newton");
    expect(first.correctAnswer).toBe("B");
    expect(first.type).toBe("single_choice");

    expect(second.marks).toBe(2);
    expect(second.type).toBe("multi_choice");
    expect(second.correctAnswer).toEqual(["A", "C"]);

    expect(third.options.map((option) => option.label)).toEqual(["A", "B", "C", "D"]);
    expect(third.correctAnswer).toBe("A");

    expect(fourth.type).toBe("numeric");
    expect(fourth.correctAnswer).toBe(4);

    expect(fifth.type).toBe("short_answer");
    expect(fifth.correctAnswer).toBe("inertia");

    expect(document.questions.every((question) => question.confidence > 0.5)).toBe(true);
    expect(document.warnings.join(" ")).not.toMatch(/missing an answer key/i);
  });

  it("splits inline options and parenthesised option lists", () => {
    const document = parsePdfText([
      {
        pageNumber: 1,
        text: `1. Capital of France? A) Paris B) Rome C) Berlin D) Madrid
2. Which is a prime? (A) 4 (B) 6 (C) 7 (D) 9

Answer Key
1. A
2. C`,
      },
    ]);

    expect(document.questions).toHaveLength(2);
    expect(document.questions[0]!.prompt).toBe("Capital of France?");
    expect(document.questions[0]!.options).toHaveLength(4);
    expect(document.questions[0]!.options[0]).toEqual({ label: "A", text: "Paris" });
    expect(document.questions[1]!.options[2]).toEqual({ label: "C", text: "7" });
  });

  it("warns when no answer key exists and leaves answers empty", () => {
    const document = parsePdfText([
      {
        pageNumber: 1,
        text: `1. What is 2 + 2?
A. 3
B. 4

2. Name a gas.`,
      },
    ]);

    expect(document.questions).toHaveLength(2);
    expect(document.questions[0]!.correctAnswer).toBe("");
    expect(document.questions[0]!.correctLabels).toEqual([]);
    expect(document.warnings.join(" ")).toMatch(/No answer key section/i);
    expect(document.warnings.join(" ")).toMatch(/correct answer missing/i);
  });

  it("warns instead of inventing questions for empty or unreadable text", () => {
    const document = parsePdfText([{ pageNumber: 1, text: "" }]);

    expect(document.questions).toEqual([]);
    expect(document.warnings[0]).toMatch(/No text/i);
  });

  it("does not treat the page number or footer as a question", () => {
    const document = parsePdfText([
      {
        pageNumber: 3,
        text: `1. Pick one.
A. Yes
B. No
Page 3 of 10

2. Pick another.
A. One
B. Two`,
      },
    ]);

    expect(document.questions).toHaveLength(2);
    expect(document.questions[0]!.sourcePage).toBe(3);
    expect(document.questions[1]!.prompt).toBe("Pick another.");
  });
});
