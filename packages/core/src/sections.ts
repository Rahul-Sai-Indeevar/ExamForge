import type { Question, Section } from "./types";

export interface SectionWindow {
  sectionId: string;
  /** Epoch milliseconds. */
  startsAt: number;
  /** Epoch milliseconds. */
  endsAt: number;
}

export interface BuildSectionWindowsInput {
  sections: Section[];
  questions: Pick<Question, "sectionId">[];
  startedAt: Date;
  overallEndsAt: Date;
  /** Section timing is opt-in through exam settings. */
  enabled: boolean;
}

/**
 * Build contiguous per-section windows from the attempt start time.
 *
 * Section timing is only enabled when every section that actually has
 * questions also has a positive duration. Otherwise the attempt falls back to
 * the single overall timer, which avoids inventing time limits.
 */
export function buildSectionWindows(input: BuildSectionWindowsInput): SectionWindow[] | null {
  if (!input.enabled) return null;

  const usedSectionIds = new Set(
    input.questions
      .map((question) => question.sectionId)
      .filter((sectionId): sectionId is string => Boolean(sectionId)),
  );

  if (usedSectionIds.size === 0) return null;
  if (input.questions.some((question) => !question.sectionId)) return null;

  const ordered = input.sections
    .filter((section) => usedSectionIds.has(section.id))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  if (ordered.length === 0) return null;
  if (ordered.some((section) => !section.durationMinutes || section.durationMinutes <= 0)) {
    return null;
  }

  const overallEnd = input.overallEndsAt.getTime();
  let cursor = input.startedAt.getTime();
  const windows: SectionWindow[] = [];

  for (const section of ordered) {
    if (cursor >= overallEnd) break;
    const end = Math.min(overallEnd, cursor + (section.durationMinutes ?? 0) * 60_000);
    if (end <= cursor) break;
    windows.push({ sectionId: section.id, startsAt: cursor, endsAt: end });
    cursor = end;
  }

  return windows.length > 0 ? windows : null;
}

/**
 * The active window at `now`. Before the first window starts, the first
 * section is active; after the last window ends, null means the exam is over.
 */
export function getActiveSectionWindow(
  windows: SectionWindow[] | null,
  now: number = Date.now(),
): SectionWindow | null {
  if (!windows || windows.length === 0) return null;
  const first = windows[0];
  if (!first) return null;
  if (now < first.startsAt) return first;

  for (const window of windows) {
    if (now < window.endsAt) return window;
  }

  return null;
}
