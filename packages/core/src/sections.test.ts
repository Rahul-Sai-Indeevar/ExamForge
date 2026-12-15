import { describe, expect, it } from "vitest";
import type { Question, Section } from "./types";
import { buildSectionWindows, getActiveSectionWindow } from "./sections";

const startedAt = new Date("2026-01-01T10:00:00.000Z");
const overallEndsAt = new Date("2026-01-01T11:00:00.000Z");

function section(id: string, orderIndex: number, durationMinutes?: number): Section {
  return { id, title: id, orderIndex, durationMinutes };
}

function question(sectionId?: string): Pick<Question, "sectionId"> {
  return { sectionId };
}

function windows(enabled = true) {
  return buildSectionWindows({
    sections: [section("a", 0, 10), section("b", 1, 20)],
    questions: [question("a"), question("b")],
    startedAt,
    overallEndsAt,
    enabled,
  });
}

describe("buildSectionWindows", () => {
  it("builds contiguous windows in section order", () => {
    const result = windows();
    expect(result).toHaveLength(2);
    expect(result?.[0]).toEqual({
      sectionId: "a",
      startsAt: startedAt.getTime(),
      endsAt: startedAt.getTime() + 10 * 60_000,
    });
    expect(result?.[1]?.startsAt).toBe(startedAt.getTime() + 10 * 60_000);
    expect(result?.[1]?.endsAt).toBe(startedAt.getTime() + 30 * 60_000);
  });

  it("is disabled when the setting is off", () => {
    expect(windows(false)).toBeNull();
  });

  it("falls back to the overall timer when any used section lacks a duration", () => {
    const result = buildSectionWindows({
      sections: [section("a", 0, 10), section("b", 1)],
      questions: [question("a"), question("b")],
      startedAt,
      overallEndsAt,
      enabled: true,
    });
    expect(result).toBeNull();
  });

  it("ignores empty sections and disables timing for questions without a section", () => {
    const emptySection = buildSectionWindows({
      sections: [section("a", 0, 10), section("b", 1, 20), section("empty", 2)],
      questions: [question("a")],
      startedAt,
      overallEndsAt,
      enabled: true,
    });
    expect(emptySection).toHaveLength(1);
    expect(emptySection?.[0]?.sectionId).toBe("a");

    const unassigned = buildSectionWindows({
      sections: [section("a", 0, 10)],
      questions: [question("a"), question(undefined)],
      startedAt,
      overallEndsAt,
      enabled: true,
    });
    expect(unassigned).toBeNull();
  });

  it("caps windows at the overall attempt deadline", () => {
    const result = buildSectionWindows({
      sections: [section("a", 0, 30), section("b", 1, 30)],
      questions: [question("a"), question("b")],
      startedAt,
      overallEndsAt: new Date(startedAt.getTime() + 20 * 60_000),
      enabled: true,
    });
    expect(result).toHaveLength(1);
    expect(result?.[0]?.endsAt).toBe(startedAt.getTime() + 20 * 60_000);
  });

  it("returns null when there are no questions", () => {
    expect(
      buildSectionWindows({
        sections: [section("a", 0, 10)],
        questions: [],
        startedAt,
        overallEndsAt,
        enabled: true,
      }),
    ).toBeNull();
  });
});

describe("getActiveSectionWindow", () => {
  const result = windows();

  it("activates the first section before and during its window", () => {
    expect(getActiveSectionWindow(result, startedAt.getTime() - 1000)?.sectionId).toBe("a");
    expect(getActiveSectionWindow(result, startedAt.getTime() + 5 * 60_000)?.sectionId).toBe("a");
  });

  it("moves to the next section exactly at the boundary", () => {
    expect(getActiveSectionWindow(result, startedAt.getTime() + 10 * 60_000)?.sectionId).toBe("b");
  });

  it("returns null after the final section closes", () => {
    expect(getActiveSectionWindow(result, startedAt.getTime() + 30 * 60_000)).toBeNull();
  });

  it("returns null for an empty schedule", () => {
    expect(getActiveSectionWindow(null)).toBeNull();
    expect(getActiveSectionWindow([])).toBeNull();
  });
});
