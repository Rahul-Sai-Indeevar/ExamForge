/**
 * Lightweight table detection for extracted text.
 *
 * We do not guess a full grid layout from raw PDF operators here. Instead we
 * identify rows that already carry explicit column separators (pipes, tabs or
 * runs of spaces) and keep them as structured rows so the structuring prompt
 * and the review UI can preserve them. Vision/structuring can add table content
 * to a question's prompt when the PDF table is not text-selectable.
 */

export interface DetectedTable {
  pageNumber: number;
  startLine: number;
  endLine: number;
  rows: string[][];
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s+/g, "")));
}

function splitTableLine(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  if (trimmed.includes("|")) {
    const cells = trimmed
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((cell) => cell.trim());
    return cells.length >= 2 ? cells : null;
  }

  if (trimmed.includes("\t")) {
    const cells = trimmed.split(/\t+/).map((cell) => cell.trim());
    return cells.length >= 2 ? cells : null;
  }

  const spaced = trimmed.split(/\s{2,}/).map((cell) => cell.trim());
  return spaced.length >= 2 ? spaced : null;
}

export function extractTables(pages: { pageNumber: number; text: string }[]): {
  tables: DetectedTable[];
  pages: { pageNumber: number; text: string }[];
} {
  const tables: DetectedTable[] = [];
  const nextPages: { pageNumber: number; text: string }[] = [];

  for (const page of pages) {
    const lines = page.text.split(/\r?\n/);
    const output: string[] = [];
    let activeRows: string[][] = [];
    let activeStart = -1;

    const flush = (endLine: number) => {
      if (activeRows.length >= 2) {
        tables.push({
          pageNumber: page.pageNumber,
          startLine: activeStart,
          endLine,
          rows: activeRows,
        });
        output.push("");
        output.push(...activeRows.map((row) => `| ${row.join(" | ")} |`));
        output.push("");
      } else if (activeRows.length === 1 && activeRows[0]) {
        output.push(...activeRows.map((row) => `| ${row.join(" | ")} |`));
      }
      activeRows = [];
      activeStart = -1;
    };

    lines.forEach((line, index) => {
      const cells = splitTableLine(line);
      if (!cells) {
        flush(index - 1);
        output.push(line);
        return;
      }

      if (isSeparatorRow(cells)) {
        if (activeRows.length === 0) activeStart = index;
        return;
      }

      if (activeRows.length === 0) activeStart = index;
      activeRows.push(cells);
    });

    flush(lines.length - 1);
    nextPages.push({ pageNumber: page.pageNumber, text: output.join("\n") });
  }

  return { tables, pages: nextPages };
}

export function formatTableRows(rows: string[][]): string {
  if (rows.length === 0) return "";
  const columns = Math.max(...rows.map((row) => row.length));
  const normalised = rows.map((row) => [
    ...row,
    ...Array.from({ length: Math.max(0, columns - row.length) }, () => ""),
  ]);
  const header = normalised[0]!;
  const divider = header.map(() => "---");
  return [header, divider, ...normalised.slice(1)]
    .map((row) => `| ${row.join(" | ")} |`)
    .join("\n");
}
