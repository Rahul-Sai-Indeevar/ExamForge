import { describe, expect, it } from "vitest";
import { reflowPageText, type LayoutTextItem } from "./layout";

function item(
  text: string,
  x: number,
  y: number,
  width = text.length * 6,
  height = 10,
): LayoutTextItem {
  return { text, x, y, width, height, fontSize: 12 };
}

describe("reflowPageText", () => {
  it("keeps single-column reading order from top to bottom", () => {
    const result = reflowPageText(
      [
        item("Physics Paper", 50, 780, 200),
        item("1. What is force?", 50, 720, 180),
        item("(A) Joule", 50, 690, 90),
        item("(B) Newton", 50, 660, 100),
      ],
      600,
      842,
    );

    expect(result.twoColumn).toBe(false);
    expect(result.lines).toEqual(["Physics Paper", "1. What is force?", "(A) Joule", "(B) Newton"]);
  });

  it("orders a two-column page by vertical zones, left column before right", () => {
    const result = reflowPageText(
      [
        item("Physics Paper", 40, 790, 320),
        item("1. Left question one", 40, 740, 190),
        item("2. Left question two", 40, 700, 190),
        item("3. Left question three", 40, 660, 190),
        item("4. Left question four", 40, 620, 190),
        item("1. Right question one", 330, 740, 190),
        item("2. Right question two", 330, 700, 190),
        item("3. Right question three", 330, 660, 190),
        item("4. Right question four", 330, 620, 200),
        item("END OF SECTION", 40, 560, 520),
      ],
      600,
      842,
    );

    expect(result.twoColumn).toBe(true);
    expect(result.lines).toEqual([
      "Physics Paper",
      "1. Left question one",
      "2. Left question two",
      "3. Left question three",
      "4. Left question four",
      "1. Right question one",
      "2. Right question two",
      "3. Right question three",
      "4. Right question four",
      "END OF SECTION",
    ]);
  });

  it("flushes column zones around full-width section headers", () => {
    const result = reflowPageText(
      [
        item("Physics Paper", 40, 790, 320),
        item("1. Left one", 40, 740, 140),
        item("2. Left two", 40, 700, 140),
        item("3. Left three", 40, 660, 140),
        item("4. Left four", 40, 620, 140),
        item("1. Right one", 340, 740, 140),
        item("2. Right two", 340, 700, 140),
        item("3. Right three", 340, 660, 140),
        item("4. Right four", 340, 620, 140),
        item("SECTION B", 40, 570, 520),
        item("5. Left five", 40, 520, 140),
        item("6. Left six", 40, 480, 140),
        item("7. Left seven", 40, 440, 140),
        item("8. Left eight", 40, 400, 140),
        item("5. Right five", 340, 520, 140),
        item("6. Right six", 340, 480, 140),
        item("7. Right seven", 340, 440, 140),
        item("8. Right eight", 340, 400, 140),
      ],
      600,
      842,
    );

    expect(result.twoColumn).toBe(true);
    expect(result.lines).toEqual([
      "Physics Paper",
      "1. Left one",
      "2. Left two",
      "3. Left three",
      "4. Left four",
      "1. Right one",
      "2. Right two",
      "3. Right three",
      "4. Right four",
      "SECTION B",
      "5. Left five",
      "6. Left six",
      "7. Left seven",
      "8. Left eight",
      "5. Right five",
      "6. Right six",
      "7. Right seven",
      "8. Right eight",
    ]);
  });

  it("preserves table-like spaced columns in single-column text", () => {
    const result = reflowPageText(
      [
        item("Element", 40, 700, 60),
        item("Symbol", 260, 700, 60),
        item("Atomic number", 470, 700, 100),
        item("Hydrogen", 40, 670, 70),
        item("H", 260, 670, 10),
        item("1", 470, 670, 10),
      ],
      700,
      842,
    );

    expect(result.twoColumn).toBe(false);
    expect(result.lines[0]).toContain("Element");
    expect(result.lines[0]).toContain("Symbol");
    expect(result.lines[0]).toContain("Atomic number");
    expect(result.lines[1]).toContain("Hydrogen");
    expect(result.lines[1]).toContain("H");
  });
});
