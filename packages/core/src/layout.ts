/**
 * Page layout reconstruction for PDF text items.
 *
 * PDF.js gives text fragments with page-space coordinates (origin bottom-left).
 * This module turns those fragments into reading-order lines, reconstructing
 * two-column pages as top-to-bottom zones with left-column text before
 * right-column text inside each zone. It is dependency-free so it can be
 * unit-tested with synthetic coordinates.
 */

export interface LayoutTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize?: number;
  hasEOL?: boolean;
}

export interface PageLayoutResult {
  text: string;
  lines: string[];
  twoColumn: boolean;
}

interface RowSegment {
  text: string;
  x: number;
  right: number;
  width: number;
}

interface LayoutRow {
  y: number;
  height: number;
  segments: RowSegment[];
}

function itemFontSize(item: LayoutTextItem): number {
  return Math.max(item.fontSize ?? 0, item.height, 8);
}

function joinSegmentItems(items: LayoutTextItem[]): RowSegment | null {
  const cleaned = items.filter((item) => item.text.trim().length > 0);
  if (cleaned.length === 0) return null;

  cleaned.sort((a, b) => a.x - b.x);

  let text = "";
  let previous: LayoutTextItem | null = null;

  for (const item of cleaned) {
    const piece = item.text.replace(/\s+/g, " ").trim();
    if (!piece) continue;

    if (previous) {
      const gap = item.x - (previous.x + previous.width);
      const fontSize = Math.max(itemFontSize(item), itemFontSize(previous));
      const needsSpace =
        gap > fontSize * 0.25 &&
        !/\s$/.test(text) &&
        !/^[,.;:!?)]/.test(piece) &&
        !/^[(\[]/.test(piece);
      if (needsSpace) text += gap > fontSize * 1.8 ? "  " : " ";
    }

    text += piece;
    previous = item;
  }

  const trimmed = text.trim();
  if (!trimmed) return null;

  const first = cleaned[0]!;
  const last = cleaned[cleaned.length - 1]!;

  return {
    text: trimmed,
    x: first.x,
    right: last.x + last.width,
    width: Math.max(0, last.x + last.width - first.x),
  };
}

function buildRows(items: LayoutTextItem[], pageWidth: number): LayoutRow[] {
  const usable = items.filter((item) => item.text.trim().length > 0);
  if (usable.length === 0) return [];

  const sorted = [...usable].sort((a, b) => b.y - a.y || a.x - b.x);
  const rowGroups: LayoutTextItem[][] = [];

  for (const item of sorted) {
    const current = rowGroups[rowGroups.length - 1];
    if (!current) {
      rowGroups.push([item]);
      continue;
    }

    const referenceY =
      current.reduce((sum, entry) => sum + entry.y, 0) / Math.max(1, current.length);
    const referenceHeight = Math.max(...current.map(itemFontSize));
    const tolerance = Math.max(2.5, Math.min(referenceHeight, itemFontSize(item)) * 0.45);

    if (Math.abs(item.y - referenceY) <= tolerance) {
      current.push(item);
    } else {
      rowGroups.push([item]);
    }
  }

  const gapThreshold = Math.max(20, pageWidth * 0.1);

  return rowGroups.map((group) => {
    const ordered = [...group].sort((a, b) => a.x - b.x);
    const groups: LayoutTextItem[][] = [];

    for (const item of ordered) {
      const current = groups[groups.length - 1];
      if (!current) {
        groups.push([item]);
        continue;
      }
      const previous = current[current.length - 1]!;
      const gap = item.x - (previous.x + previous.width);
      if (gap > gapThreshold) groups.push([item]);
      else current.push(item);
    }

    const segments = groups
      .map(joinSegmentItems)
      .filter((segment): segment is RowSegment => segment !== null);

    const firstItem = ordered[0]!;
    return {
      y: group.reduce((sum, item) => sum + item.y, 0) / group.length,
      height: Math.max(...group.map(itemFontSize), firstItem.height),
      segments,
    };
  });
}

function overlapLength(a: { min: number; max: number }, b: { min: number; max: number }): number {
  return Math.max(0, Math.min(a.max, b.max) - Math.max(a.min, b.min));
}

function isTwoColumnRow(row: LayoutRow, pageWidth: number): boolean {
  if (row.segments.length !== 2) return false;
  const [left, right] = row.segments as [RowSegment, RowSegment];
  const mid = pageWidth / 2;
  const crossTolerance = Math.max(8, pageWidth * 0.045);
  const gutter = Math.max(18, pageWidth * 0.06);

  return (
    left.right <= mid + crossTolerance &&
    right.x >= mid - crossTolerance &&
    right.x - left.right >= gutter
  );
}

function isWideRow(row: LayoutRow, pageWidth: number): boolean {
  const mid = pageWidth / 2;
  return row.segments.some((segment) => segment.x < mid && segment.right > mid);
}

function rowText(row: LayoutRow): string {
  return row.segments
    .map((segment) => segment.text)
    .filter(Boolean)
    .join("  ")
    .trim();
}

function flushZone(output: string[], left: LayoutRow[], right: LayoutRow[]): void {
  for (const row of left) {
    const text = rowText(row);
    if (text) output.push(text);
  }
  for (const row of right) {
    const text = rowText(row);
    if (text) output.push(text);
  }
  left.length = 0;
  right.length = 0;
}

export function reflowPageText(
  items: LayoutTextItem[],
  pageWidth: number,
  pageHeight?: number,
): PageLayoutResult {
  const rows = buildRows(items, Math.max(pageWidth, 1));

  if (rows.length === 0) {
    return { text: "", lines: [], twoColumn: false };
  }

  const columnRows = rows.filter((row) => isTwoColumnRow(row, pageWidth));
  const leftYs = columnRows
    .filter((row) => (row.segments[0]?.x ?? pageWidth) < pageWidth / 2)
    .map((row) => row.y);
  const rightYs = columnRows
    .filter((row) => (row.segments[1]?.x ?? 0) >= pageWidth / 2)
    .map((row) => row.y);

  const leftSpan =
    leftYs.length > 0 ? { min: Math.min(...leftYs), max: Math.max(...leftYs) } : null;
  const rightSpan =
    rightYs.length > 0 ? { min: Math.min(...rightYs), max: Math.max(...rightYs) } : null;

  const verticalSpan = Math.max(
    1,
    Math.max(...rows.map((row) => row.y)) - Math.min(...rows.map((row) => row.y)),
  );
  const representedSpan =
    pageHeight && pageHeight > 0 ? Math.min(verticalSpan, pageHeight) : verticalSpan;

  const twoColumn =
    columnRows.length >= 4 &&
    leftYs.length >= 3 &&
    rightYs.length >= 3 &&
    columnRows.length >= Math.max(4, Math.floor(rows.length * 0.35)) &&
    leftSpan !== null &&
    rightSpan !== null &&
    overlapLength(leftSpan, rightSpan) >= Math.min(verticalSpan * 0.25, representedSpan * 0.2);

  if (!twoColumn) {
    const lines = rows
      .map(rowText)
      .map((line) => line.trim())
      .filter(Boolean);
    return { text: lines.join("\n"), lines, twoColumn: false };
  }

  const output: string[] = [];
  const zoneLeft: LayoutRow[] = [];
  const zoneRight: LayoutRow[] = [];

  for (const row of rows) {
    if (isTwoColumnRow(row, pageWidth)) {
      const [left, right] = row.segments as [RowSegment, RowSegment];
      zoneLeft.push({ ...row, segments: [left] });
      zoneRight.push({ ...row, segments: [right] });
      continue;
    }

    if (isWideRow(row, pageWidth) || row.segments.length !== 2) {
      flushZone(output, zoneLeft, zoneRight);
      const text = rowText(row);
      if (text) output.push(text);
      continue;
    }

    // A two-segment row that is not clearly split into columns is treated as
    // a single full-width line, which keeps full-width prompts together.
    flushZone(output, zoneLeft, zoneRight);
    const text = rowText(row);
    if (text) output.push(text);
  }

  flushZone(output, zoneLeft, zoneRight);

  const lines = output.map((line) => line.trim()).filter(Boolean);
  return { text: lines.join("\n"), lines, twoColumn: true };
}
