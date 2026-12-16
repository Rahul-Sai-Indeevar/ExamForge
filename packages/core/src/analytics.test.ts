import { describe, expect, it } from "vitest";
import {
  buildAttemptMetrics,
  buildPerformanceRows,
  buildProfileAnalytics,
  compareAttemptMetrics,
  compareTopicRows,
  findWeakTopics,
  rowPercentage,
  type AttemptMetrics,
  type ProfileAnalyticsAttempt,
} from "./analytics";
import { gradeAttempt } from "./scoring";
import type { BreakdownRow, Question } from "./types";

const questions: Question[] = [
  {
    id: "q1",
    type: "single_choice",
    prompt: "Kinematics 1",
    options: [
      { label: "A", text: "A" },
      { label: "B", text: "B" },
    ],
    correctAnswer: "A",
    topic: "Kinematics",
    marks: 4,
  },
  {
    id: "q2",
    type: "single_choice",
    prompt: "Kinematics 2",
    options: [
      { label: "A", text: "A" },
      { label: "B", text: "B" },
    ],
    correctAnswer: "B",
    topic: "Kinematics",
    marks: 4,
  },
  {
    id: "q3",
    type: "single_choice",
    prompt: "Organic 1",
    options: [
      { label: "A", text: "A" },
      { label: "B", text: "B" },
    ],
    correctAnswer: "A",
    topic: "Organic Chemistry",
    marks: 4,
  },
  {
    id: "q4",
    type: "single_choice",
    prompt: "Organic 2",
    options: [
      { label: "A", text: "A" },
      { label: "B", text: "B" },
    ],
    correctAnswer: "B",
    topic: "Organic Chemistry",
    marks: 4,
  },
];

const extraQuestion: Question = {
  id: "q5",
  type: "single_choice",
  prompt: "Calculus 1",
  options: [
    { label: "A", text: "A" },
    { label: "B", text: "B" },
  ],
  correctAnswer: "C",
  topic: "Calculus",
  marks: 4,
};

function metricsFor(
  questionList: Question[],
  answers: { questionId: string; response: string | null }[],
  durationSeconds: number,
): AttemptMetrics {
  const graded = gradeAttempt({ questions: questionList, answers });
  return buildAttemptMetrics(graded, durationSeconds);
}

function row(overrides: Partial<BreakdownRow> & Pick<BreakdownRow, "key">): BreakdownRow {
  const label = overrides.label ?? overrides.key;
  return {
    label,
    questionCount: 1,
    correct: 1,
    incorrect: 0,
    unanswered: 0,
    marks: 4,
    maxMarks: 4,
    ...overrides,
  };
}

describe("buildAttemptMetrics", () => {
  it("captures score, accuracy, counts, duration and topic rows", () => {
    const graded = gradeAttempt({
      questions: questions.slice(0, 3),
      answers: [
        { questionId: "q1", response: "A" },
        { questionId: "q2", response: "A" },
        { questionId: "q3", response: "A" },
      ],
    });
    const metrics = buildAttemptMetrics(graded, 125.4);

    expect(metrics).toMatchObject({
      totalMarks: 8,
      maxMarks: 12,
      percentage: 66.67,
      accuracy: 66.67,
      correctCount: 2,
      wrongCount: 1,
      unansweredCount: 0,
      attemptedCount: 3,
      durationSeconds: 125,
    });
    expect(metrics.topics.map((topic) => topic.key).sort()).toEqual([
      "Kinematics",
      "Organic Chemistry",
    ]);
  });

  it("treats a missing duration as zero and never produces negative time", () => {
    const graded = gradeAttempt({ questions: [], answers: [] });

    expect(buildAttemptMetrics(graded, null).durationSeconds).toBe(0);
    expect(buildAttemptMetrics(graded, -20).durationSeconds).toBe(0);
  });
});

describe("compareAttemptMetrics", () => {
  // Baseline: Kinematics 50% (1 correct, 1 wrong), Organic 0% (1 wrong, 1 skipped).
  const baseline = metricsFor(
    questions,
    [
      { questionId: "q1", response: "A" },
      { questionId: "q2", response: "A" },
      { questionId: "q3", response: "B" },
    ],
    600,
  );
  // Current: Kinematics 50%, Organic 50%, new Calculus topic 100%.
  const current = metricsFor(
    [...questions, extraQuestion],
    [
      { questionId: "q1", response: "A" },
      { questionId: "q2", response: "A" },
      { questionId: "q3", response: "B" },
      { questionId: "q4", response: "B" },
      { questionId: "q5", response: "C" },
    ],
    480,
  );

  it("reports improvement deltas for marks, percentage, accuracy and time", () => {
    const comparison = compareAttemptMetrics(current, baseline);

    expect(comparison.score).toEqual({ current: 12, baseline: 4, delta: 8 });
    expect(comparison.percentage).toEqual({ current: 60, baseline: 25, delta: 35 });
    expect(comparison.accuracy).toEqual({ current: 60, baseline: 33.33, delta: 26.67 });
    expect(comparison.time).toEqual({ current: 480, baseline: 600, delta: -120 });
    expect(comparison.correct).toEqual({ current: 3, baseline: 1, delta: 2 });
    expect(comparison.wrong).toEqual({ current: 2, baseline: 2, delta: 0 });
    expect(comparison.skipped).toEqual({ current: 0, baseline: 1, delta: -1 });
  });

  it("computes per-topic deltas and flags new and weak topics", () => {
    const comparison = compareAttemptMetrics(current, baseline);

    expect(
      comparison.topics.map((topic) => ({
        key: topic.key,
        status: topic.status,
        delta: topic.delta,
        baselinePercentage: topic.baselinePercentage,
        currentPercentage: topic.currentPercentage,
        isWeak: topic.isWeak,
      })),
    ).toEqual([
      {
        key: "Kinematics",
        status: "unchanged",
        delta: 0,
        baselinePercentage: 50,
        currentPercentage: 50,
        isWeak: true,
      },
      {
        key: "Organic Chemistry",
        status: "improved",
        delta: 50,
        baselinePercentage: 0,
        currentPercentage: 50,
        isWeak: true,
      },
      {
        key: "Calculus",
        status: "new",
        delta: null,
        baselinePercentage: null,
        currentPercentage: 100,
        isWeak: false,
      },
    ]);
  });

  it("reports zero deltas when the attempts are identical", () => {
    const comparison = compareAttemptMetrics(current, { ...current, topics: current.topics });

    expect(comparison.score.delta).toBe(0);
    expect(comparison.percentage.delta).toBe(0);
    expect(comparison.accuracy.delta).toBe(0);
    expect(comparison.time.delta).toBe(0);
    expect(comparison.topics.every((topic) => topic.status === "unchanged")).toBe(true);
  });

  it("handles negative marks without hiding a regression", () => {
    const negativeQuestion: Question = {
      ...extraQuestion,
      id: "neg",
      topic: "Kinematics",
      negativeMarks: 2,
    };
    const wrong = metricsFor([negativeQuestion], [{ questionId: "neg", response: "B" }], 100);
    const skipped = metricsFor([negativeQuestion], [], 100);

    const comparison = compareAttemptMetrics(wrong, skipped);
    expect(comparison.score).toEqual({ current: -2, baseline: 0, delta: -2 });
    expect(comparison.topics[0]).toMatchObject({
      key: "Kinematics",
      currentPercentage: -50,
      baselinePercentage: 0,
      delta: -50,
      status: "regressed",
      isWeak: true,
    });
  });
});

describe("compareTopicRows", () => {
  it("sorts topics weakest first and marks missing baselines as new", () => {
    const currentRows = [
      row({ key: "Kinematics", marks: 4, maxMarks: 4 }),
      row({ key: "Organic Chemistry", marks: 2, maxMarks: 4 }),
      row({ key: "Calculus", marks: 3, maxMarks: 4 }),
    ];
    const baselineRows = [
      row({ key: "Organic Chemistry", marks: 4, maxMarks: 4 }),
      row({ key: "Kinematics", marks: 2, maxMarks: 4 }),
      row({ key: "Geometry", marks: 0, maxMarks: 4 }),
    ];

    const deltas = compareTopicRows(currentRows, baselineRows);

    expect(deltas.map((topic) => topic.key)).toEqual([
      "Organic Chemistry",
      "Calculus",
      "Kinematics",
    ]);
    expect(deltas[0]).toMatchObject({
      status: "regressed",
      currentPercentage: 50,
      baselinePercentage: 100,
      delta: -50,
      isWeak: true,
    });
    expect(deltas[1]).toMatchObject({ status: "new", delta: null, baselinePercentage: null });
    expect(deltas[2]).toMatchObject({
      status: "improved",
      currentPercentage: 100,
      baselinePercentage: 50,
      delta: 50,
    });
  });

  it("treats zero-max-mark rows as zero percent rather than dividing by zero", () => {
    expect(rowPercentage({ marks: 4, maxMarks: 0 })).toBe(0);
    const [topic] = compareTopicRows([row({ key: "Empty", marks: 0, maxMarks: 0 })]);
    expect(topic?.currentPercentage).toBe(0);
    expect(topic?.isWeak).toBe(true);
  });
});

describe("findWeakTopics", () => {
  it("returns topics below the threshold sorted weakest first, then by marks weight", () => {
    const rows = [
      row({ key: "Kinematics", marks: 8, maxMarks: 8 }),
      row({ key: "Organic Chemistry", marks: 2, maxMarks: 4 }),
      row({ key: "Thermodynamics", marks: 1, maxMarks: 4 }),
      row({ key: "Optics", marks: 0, maxMarks: 8 }),
      row({ key: "Modern Physics", marks: 0, maxMarks: 4 }),
    ];

    const weak = findWeakTopics(rows);

    expect(weak.map((topic) => topic.key)).toEqual([
      "Optics",
      "Modern Physics",
      "Thermodynamics",
      "Organic Chemistry",
    ]);
  });

  it("uses a strict threshold and ignores rows with no questions", () => {
    const rows = [
      row({ key: "Exactly sixty", marks: 6, maxMarks: 10 }),
      row({ key: "No questions", marks: 0, maxMarks: 0, questionCount: 0 }),
      row({ key: "Below", marks: 5, maxMarks: 10 }),
    ];

    expect(findWeakTopics(rows).map((topic) => topic.key)).toEqual(["Below"]);
    expect(findWeakTopics(rows, 50)).toEqual([]);
    expect(findWeakTopics(rows, 51).map((topic) => topic.key)).toEqual(["Below"]);
  });
});

describe("advanced performance analytics", () => {
  const sections = [
    { id: "s-mech", title: "Mechanics", orderIndex: 0 },
    { id: "s-org", title: "Organic", orderIndex: 1 },
  ];

  const analyticsQuestions: Question[] = [
    {
      id: "a1",
      type: "single_choice",
      prompt: "Mechanics easy",
      options: [
        { label: "A", text: "A" },
        { label: "B", text: "B" },
      ],
      correctAnswer: "A",
      topic: "Kinematics",
      difficulty: "easy",
      sectionId: "s-mech",
      marks: 4,
    },
    {
      id: "a2",
      type: "single_choice",
      prompt: "Mechanics medium",
      options: [
        { label: "A", text: "A" },
        { label: "B", text: "B" },
      ],
      correctAnswer: "B",
      topic: "Kinematics",
      difficulty: "medium",
      sectionId: "s-mech",
      marks: 4,
    },
    {
      id: "a3",
      type: "single_choice",
      prompt: "Organic hard",
      options: [
        { label: "A", text: "A" },
        { label: "B", text: "B" },
      ],
      correctAnswer: "A",
      topic: "Organic Chemistry",
      difficulty: "hard",
      sectionId: "s-org",
      marks: 4,
    },
    {
      id: "a4",
      type: "single_choice",
      prompt: "Organic hard two",
      options: [
        { label: "A", text: "A" },
        { label: "B", text: "B" },
      ],
      correctAnswer: "B",
      topic: "Organic Chemistry",
      difficulty: "hard",
      sectionId: "s-org",
      marks: 8,
    },
    {
      id: "b1",
      type: "single_choice",
      prompt: "Mechanics easy retry",
      options: [
        { label: "A", text: "A" },
        { label: "B", text: "B" },
      ],
      correctAnswer: "A",
      topic: "Kinematics",
      difficulty: "easy",
      sectionId: "s-mech",
      marks: 4,
    },
    {
      id: "b2",
      type: "single_choice",
      prompt: "Organic hard retry",
      options: [
        { label: "A", text: "A" },
        { label: "B", text: "B" },
      ],
      correctAnswer: "B",
      topic: "Organic Chemistry",
      difficulty: "hard",
      sectionId: "s-org",
      marks: 4,
    },
  ];

  function analyticsAttempt(
    id: string,
    questions: Question[],
    startedAt: string,
    durationSeconds: number,
    answers: { questionId: string; response: string | null; timeSpentSeconds: number }[],
  ): ProfileAnalyticsAttempt {
    return {
      id,
      testId: "test-1",
      testTitle: "Physics mock",
      startedAt,
      durationSeconds,
      graded: gradeAttempt({ questions, answers }),
      questions,
      sections,
    };
  }

  const firstAttempt = analyticsAttempt(
    "attempt-1",
    analyticsQuestions.slice(0, 4),
    "2026-01-05T10:00:00.000Z",
    200,
    [
      { questionId: "a1", response: "A", timeSpentSeconds: 30 },
      { questionId: "a2", response: "A", timeSpentSeconds: 60 },
      { questionId: "a3", response: "A", timeSpentSeconds: 90 },
      { questionId: "a4", response: null, timeSpentSeconds: 0 },
    ],
  );

  const secondAttempt = analyticsAttempt(
    "attempt-2",
    analyticsQuestions.slice(4),
    "2026-01-06T14:00:00.000Z",
    100,
    [
      { questionId: "b1", response: "A", timeSpentSeconds: 20 },
      { questionId: "b2", response: "B", timeSpentSeconds: 40 },
    ],
  );

  it("aggregates marks, accuracy and time by section, difficulty and topic", () => {
    const sectionRows = buildPerformanceRows([firstAttempt, secondAttempt], "section");
    const mechanics = sectionRows.find((row) => row.key === "mechanics");
    const organic = sectionRows.find((row) => row.key === "organic");

    expect(mechanics).toMatchObject({
      questionCount: 3,
      correct: 2,
      incorrect: 1,
      marks: 8,
      maxMarks: 12,
      percentage: 66.67,
      accuracy: 66.67,
      timeSpentSeconds: 110,
    });
    expect(organic).toMatchObject({
      questionCount: 3,
      correct: 2,
      incorrect: 0,
      unanswered: 1,
      marks: 8,
      maxMarks: 16,
      percentage: 50,
      accuracy: 100,
      timeSpentSeconds: 130,
    });

    const difficultyRows = buildPerformanceRows([firstAttempt, secondAttempt], "difficulty");
    expect(difficultyRows.map((row) => [row.key, row.percentage])).toEqual([
      ["easy", 100],
      ["medium", 0],
      ["hard", 50],
    ]);
  });

  it("builds profile summary, strongest and weakest areas, favourites and timeline", () => {
    const analytics = buildProfileAnalytics([firstAttempt, secondAttempt]);

    expect(analytics).toMatchObject({
      attemptCount: 2,
      testCount: 1,
      totalQuestions: 6,
      totalTimeSeconds: 300,
      totalMarks: 16,
      maxMarks: 28,
      averagePercentage: 70,
      averageAccuracy: 80,
      weightedPercentage: 57.14,
      bestPercentage: 100,
      latestPercentage: 100,
      totalCorrect: 4,
      totalWrong: 1,
      totalUnanswered: 1,
      lastAttemptAt: "2026-01-06T14:00:00.000Z",
    });
    expect(analytics.strongestSection?.label).toBe("Mechanics");
    expect(analytics.weakestSection?.label).toBe("Organic");
    expect(analytics.strongestTopic?.label).toBe("Kinematics");
    expect(analytics.weakestTopic?.label).toBe("Organic Chemistry");
    expect(analytics.favoriteSection?.label).toBe("Organic");
    expect(analytics.favoriteTopic?.label).toBe("Organic Chemistry");
    expect(analytics.mostAttemptedTest).toMatchObject({
      title: "Physics mock",
      attemptCount: 2,
    });
    expect(analytics.timeline.map((point) => point.id)).toEqual(["attempt-1", "attempt-2"]);
  });

  it("builds weekday/time activity blocks and a topic-difficulty heatmap", () => {
    const analytics = buildProfileAnalytics([firstAttempt, secondAttempt]);

    expect(analytics.activity.days).toHaveLength(7);
    expect(analytics.activity.blocks).toHaveLength(6);
    expect(analytics.activity.cells).toHaveLength(42);
    expect(
      analytics.activity.cells.find((cell) => cell.dayIndex === 0 && cell.blockIndex === 2),
    ).toMatchObject({
      attemptCount: 1,
      questionCount: 4,
      timeSpentSeconds: 200,
    });
    expect(analytics.activity.mostActiveDay).toBe("Mon");
    expect(analytics.activity.mostActiveBlock).toBe("08-12");

    const kinematicsEasy = analytics.topicDifficulty.cells.find(
      (cell) => cell.topic === "Kinematics" && cell.difficulty === "easy",
    );
    const organicHard = analytics.topicDifficulty.cells.find(
      (cell) => cell.topic === "Organic Chemistry" && cell.difficulty === "hard",
    );
    expect(kinematicsEasy).toMatchObject({
      questionCount: 2,
      percentage: 100,
      timeSpentSeconds: 50,
    });
    expect(organicHard).toMatchObject({
      questionCount: 3,
      percentage: 50,
      accuracy: 100,
      timeSpentSeconds: 130,
    });
  });

  it("handles an empty profile without dividing by zero", () => {
    const analytics = buildProfileAnalytics([]);

    expect(analytics).toMatchObject({
      attemptCount: 0,
      testCount: 0,
      totalQuestions: 0,
      totalTimeSeconds: 0,
      averagePercentage: 0,
      averageAccuracy: 0,
      weightedPercentage: 0,
      bestPercentage: 0,
      latestPercentage: 0,
      lastAttemptAt: null,
    });
    expect(analytics.strongestSection).toBeNull();
    expect(analytics.mostAttemptedTest).toBeNull();
    expect(analytics.topicDifficulty.topics).toEqual([]);
  });
});
