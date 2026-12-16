export const REPORT_REASON_VALUES = [
  "copyright",
  "wrong_answers",
  "spam",
  "inappropriate",
  "other",
] as const;

export const REPORT_REASONS = [
  { value: REPORT_REASON_VALUES[0], label: "Copyright or content rights" },
  { value: REPORT_REASON_VALUES[1], label: "Wrong answer key or questions" },
  { value: REPORT_REASON_VALUES[2], label: "Spam or low-quality test" },
  { value: REPORT_REASON_VALUES[3], label: "Inappropriate content" },
  { value: REPORT_REASON_VALUES[4], label: "Something else" },
] as const;
