import { describe, expect, it } from "vitest";
import { extractTables, formatTableRows } from "./tables";

describe("extractTables", () => {
  it("detects pipe, tab and spaced tables and normalises them", () => {
    const page = [
      "Which of the following is correct?",
      "Element | Symbol | Number",
      "Hydrogen | H | 1",
      "Helium | He | 2",
      "",
      "Speed\tUnit",
      "10\tm/s",
      "",
      "Name  Value  Unit",
      "Force  10  N",
      "Energy  20  J",
    ].join("\n");

    const result = extractTables([{ pageNumber: 1, text: page }]);

    expect(result.tables).toHaveLength(3);
    expect(result.tables[0]!.rows[0]).toEqual(["Element", "Symbol", "Number"]);
    expect(result.tables[0]!.rows[2]).toEqual(["Helium", "He", "2"]);
    expect(result.pages[0]!.text).toContain("| Hydrogen | H | 1 |");
  });

  it("keeps separate tables apart and ignores single rows", () => {
    const result = extractTables([
      {
        pageNumber: 1,
        text: ["A | B", "1 | 2", "plain line", "lonely | row"].join("\n"),
      },
    ]);

    expect(result.tables).toHaveLength(1);
    expect(result.tables[0]!.rows).toHaveLength(2);
  });

  it("formats rows as a pipe table with a divider", () => {
    const markdown = formatTableRows([
      ["Q", "Answer"],
      ["1", "B"],
    ]);

    expect(markdown).toBe("| Q | Answer |\n| --- | --- |\n| 1 | B |");
  });
});
