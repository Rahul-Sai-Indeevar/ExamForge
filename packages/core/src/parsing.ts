import { extractTables } from "./tables";
import type {
  AnswerValue,
  Difficulty,
  ParsedDocument,
  ParsedQuestion,
  QuestionOption,
  QuestionType,
} from "./types";

/** Plain text extracted from one PDF page. */
export interface PdfPageText {
  pageNumber: number;
  text: string;
}

export interface HeuristicParseOptions {
  /** Used when the document does not contain a recognisable title. */
  title?: string;
  subject?: string;
  examType?: string;
  durationMinutes?: number;
  defaultMarks?: number;
}

interface RawQuestion {
  number: string;
  lines: string[];
  page: number;
  section?: string;
}

interface ParsedAnswer {
  raw: string;
  labels: string[];
  numeric?: number;
}

const QUESTION_START = /^(?:Q(?:uestion)?\s*[.:]?\s*)?(\d{1,3})\s*[.):\-–—\]]\s+(.+)$/i;
const SECTION_HEADER = /^(?:section|part)\s+[A-Z0-9]+\b[\s:.\-–—]*(.*)$/i;
const ANSWER_HEADER =
  /^(?:answer\s*key|answers?\s*key|answer\s*sheet|answers|correct\s+answers?|solution\s*key|key)\b/i;
const INLINE_ANSWER = /^(?:answer|ans|correct\s+answer|key)\s*[:\-–—]\s*(.+)$/i;
const LETTER_OPTION = /^\(?([A-Ha-h])\)?[.)]\s+(.+)$/;
const NUMERIC_OPTION = /^\(([1-8])\)\s+(.+)$/;
const PAGE_NOISE = /^(?:page\s+\d+(?:\s+of\s+\d+)?|\d{1,3})$/i;

function normaliseText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1");
}

function isNoiseLine(line: string): boolean {
  return PAGE_NOISE.test(line) || line.length === 0;
}

function normaliseLabel(label: string): string {
  return label.trim().toUpperCase();
}

function cleanSectionTitle(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const stripped = raw
    .replace(/^(?:section|part)\s+[A-Z0-9]+[\s:.\-–—]*/i, "")
    .trim()
    .replace(/\s{2,}/g, " ");
  return stripped.length > 2 ? stripped : undefined;
}

function detectTitle(lines: string[], fallback?: string): string | undefined {
  for (const line of lines.slice(0, 8)) {
    if (line.length < 4 || line.length > 140) continue;
    if (!/[a-z]/i.test(line)) continue;
    if (
      /^(?:time|duration|maximum\s+marks|max\.?\s+marks|instructions?|general\s+instructions|subject|class|roll\s+no|name)\b/i.test(
        line,
      )
    ) {
      continue;
    }
    if (QUESTION_START.test(line)) break;
    return line;
  }
  return fallback;
}

function detectDuration(lines: string[]): number | undefined {
  for (const line of lines.slice(0, 30)) {
    const match = /(?:time|duration)\s*[:\-–—]?\s*(\d{1,3})\s*(min(?:ute)?s?|hours?|hrs?)/i.exec(
      line,
    );
    if (!match) continue;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    return /hour|hr/i.test(match[2] ?? "") ? amount * 60 : amount;
  }
  return undefined;
}

function detectMarks(text: string, fallback: number): number {
  const patterns = [/[[(]\s*(\d+(?:\.\d+)?)\s*marks?\s*[\])]/i, /marks?\s*[:=]\s*(\d+(?:\.\d+)?)/i];

  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > 0) return value;
    }
  }

  return fallback;
}

/** Split "A) Paris B) Rome C) Berlin D) Madrid" into option-sized lines. */
function splitInlineOptions(line: string): string[] {
  const matches = Array.from(line.matchAll(/(?:^|\s)(\(?[A-Ha-h]\)?)[.)]\s+/g)).filter(
    (match) => match.index !== undefined,
  );

  if (matches.length < 2) return [line];

  const pieces: string[] = [];
  const firstMatch = matches[0];
  if (!firstMatch) return [line];

  const lead = line.slice(0, firstMatch.index ?? 0).trim();
  if (lead) pieces.push(lead);

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    if (!match) continue;
    const start = (match.index ?? 0) + match[0].length;
    const end =
      index + 1 < matches.length ? (matches[index + 1]?.index ?? line.length) : line.length;
    const text = line.slice(start, end).trim();
    const label = (match[1] ?? "").replace(/[()]/g, "");
    pieces.push(`(${label}) ${text}`);
  }

  return pieces;
}

function parseAnswerKey(lines: string[], warnings: string[]): Map<string, ParsedAnswer> {
  const answers = new Map<string, ParsedAnswer>();

  const letterPattern =
    /(?:^|[\s,;])(?:Q(?:uestion)?\s*\.?\s*)?(\d{1,3})\s*[.):\-–—]?\s*\(?([A-Ha-h](?:\s*(?:[,&/]|\band\b)\s*[A-Ha-h])*)\)?(?=[\s,;.]|$)/g;
  const numericPattern = /(?:^|[\s,;])(\d{1,3})\s*[.):\-–—]\s*(-?\d+(?:\.\d+)?)\s*(?=$|[\s,;])/g;

  for (const line of lines) {
    const trimmed = line
      .replace(/\t+/g, " ")
      .replace(/\|/g, " ")
      .replace(/\b(?:option|choice)\s+/gi, "")
      .replace(/\b(?:answer|ans)\s*[:=\-]\s*/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!trimmed) continue;

    let matched = false;

    for (const match of trimmed.matchAll(letterPattern)) {
      const labelGroup = match[2];
      if (!labelGroup) continue;

      const labels = labelGroup
        .split(/\s*(?:[,&/]|\band\b)\s*/i)
        .map(normaliseLabel)
        .filter(Boolean);

      if (labels.length === 0) continue;
      answers.set(String(Number(match[1])), { raw: labels.join(","), labels });
      matched = true;
    }

    for (const match of trimmed.matchAll(numericPattern)) {
      const numeric = Number(match[2]);
      if (!Number.isFinite(numeric)) continue;
      answers.set(String(Number(match[1])), {
        raw: match[2] ?? String(numeric),
        labels: [],
        numeric,
      });
      matched = true;
    }

    if (matched) continue;

    // Free-text answers (short answer / true-false) such as "5. inertia",
    // and whitespace-separated cells from answer-key tables such as "5 inertia".
    const freeText = /^(?:Q(?:uestion)?\s*\.?\s*)?(\d{1,3})(?:\s*[.):\-–—]\s*|\s+)(.+)$/i.exec(
      trimmed,
    );
    if (freeText) {
      const raw = freeText[2]?.trim();
      if (raw) {
        const numericText = raw.replace(/,/g, "");
        const numeric = /^-?\d+(?:\.\d+)?$/.test(numericText) ? Number(numericText) : undefined;
        answers.set(String(Number(freeText[1])), { raw, labels: [], numeric });
      }
    }
  }

  if (answers.size === 0 && lines.length > 0) {
    warnings.push(
      "Answer key section found, but no answer entries could be read. Check the key format.",
    );
  }

  return answers;
}

function buildInlineAnswer(raw: string, options: QuestionOption[]): ParsedAnswer {
  const cleaned = raw.trim();
  const lookup = cleaned.replace(/[.;:]+$/, "").trim();
  const parts = lookup
    .split(/\s*(?:[,&/]|\band\b)\s*/i)
    .map(normaliseLabel)
    .filter(Boolean);

  const labels = parts
    .map((part) => options.find((option) => option.label.toUpperCase() === part)?.label)
    .filter((label): label is string => Boolean(label));

  if (labels.length === 0) {
    const byText = options.find(
      (option) => option.text.trim().toLowerCase() === lookup.toLowerCase(),
    );
    if (byText) labels.push(byText.label);
  }

  const numericText = lookup.replace(/,/g, "");
  const numeric =
    options.length === 0 && /^-?\d+(?:\.\d+)?$/.test(numericText) ? Number(numericText) : undefined;

  return { raw: cleaned, labels, numeric };
}

function parseQuestion(
  block: RawQuestion,
  answer: ParsedAnswer | undefined,
  options: HeuristicParseOptions,
  warnings: string[],
): ParsedQuestion {
  const rawLines = block.lines.flatMap(splitInlineOptions);
  const optionList: QuestionOption[] = [];
  const promptLines: string[] = [];
  let inlineAnswer: string | undefined;
  let hasOptions = false;

  for (const line of rawLines) {
    if (!line) continue;

    const inlineMatch = INLINE_ANSWER.exec(line);
    if (inlineMatch) {
      inlineAnswer = inlineMatch[1]?.trim() || undefined;
      continue;
    }

    const optionMatch = LETTER_OPTION.exec(line) ?? NUMERIC_OPTION.exec(line);
    if (optionMatch) {
      const label = normaliseLabel(optionMatch[1] ?? "");
      const text = (optionMatch[2] ?? "").trim();

      if (label && text) {
        hasOptions = true;
        const existing = optionList.find((option) => option.label === label);
        if (existing) {
          existing.text = `${existing.text} ${text}`.trim();
        } else {
          optionList.push({ label, text });
        }
      }
      continue;
    }

    if (hasOptions && optionList.length > 0) {
      const last = optionList[optionList.length - 1];
      if (last) last.text = `${last.text} ${line}`.trim();
    } else {
      promptLines.push(line);
    }
  }

  const prompt = promptLines.join("\n").trim();
  const marks = detectMarks([prompt, ...block.lines].join(" "), options.defaultMarks ?? 1);
  const sectionTopic = cleanSectionTitle(block.section);
  const effectiveAnswer =
    answer && answer.raw.trim().length > 0
      ? answer
      : inlineAnswer
        ? buildInlineAnswer(inlineAnswer, optionList)
        : answer;

  let type: QuestionType = "short_answer";
  let correctAnswer: AnswerValue = "";
  let confidence = 0.55;
  let matchedAnswer = false;

  if (optionList.length >= 2) {
    type = "single_choice";
    confidence += 0.15;

    if (effectiveAnswer && effectiveAnswer.labels.length > 0) {
      const valid = effectiveAnswer.labels.filter((label) =>
        optionList.some((option) => option.label === label),
      );

      if (valid.length !== effectiveAnswer.labels.length) {
        warnings.push(
          `Question ${block.number}: answer key contains labels that are not options (${effectiveAnswer.labels.join(
            ", ",
          )}).`,
        );
      }

      if (valid.length > 0) {
        correctAnswer = valid.length > 1 ? valid : (valid[0] ?? "");
        type = valid.length > 1 ? "multi_choice" : "single_choice";
        matchedAnswer = true;
        confidence += 0.18;
      }
    }
  } else if (optionList.length === 1) {
    warnings.push(`Question ${block.number}: only one option detected.`);
    type = "single_choice";
    correctAnswer = effectiveAnswer?.labels[0] ?? "";
    matchedAnswer = Boolean(effectiveAnswer?.labels.length);
    confidence -= 0.1;
  } else if (effectiveAnswer?.numeric !== undefined) {
    type = "numeric";
    correctAnswer = effectiveAnswer.numeric;
    matchedAnswer = true;
    confidence += 0.1;
  } else if (effectiveAnswer && effectiveAnswer.raw) {
    type = "short_answer";
    correctAnswer = effectiveAnswer.raw;
    matchedAnswer = true;
    confidence += 0.1;
  } else {
    type = "short_answer";
    warnings.push(`Question ${block.number}: no options or answer key detected.`);
    confidence -= 0.15;
  }

  if (!matchedAnswer) {
    warnings.push(`Question ${block.number}: correct answer missing.`);
    confidence -= 0.25;
  }

  if (prompt.length > 25) confidence += 0.05;

  const difficulty: Difficulty = "medium";

  return {
    number: block.number,
    prompt,
    options: optionList,
    correctLabels: effectiveAnswer?.labels ?? [],
    correctAnswer,
    type,
    explanation: undefined,
    topic: sectionTopic,
    difficulty,
    marks,
    negativeMarks: 0,
    confidence: Math.max(0.1, Math.min(0.95, Number(confidence.toFixed(2)))),
    sourcePage: block.page,
  };
}

/**
 * Heuristic, dependency-free parser for typed question papers.
 *
 * It is deliberately conservative: every uncertain decision lowers confidence
 * and adds a warning instead of guessing silently. The Review Studio is always
 * the next step, and Gemini can improve the result before review.
 */
export function parsePdfText(
  pages: PdfPageText[],
  options: HeuristicParseOptions = {},
): ParsedDocument {
  const warnings: string[] = [];
  const lines: { text: string; page: number }[] = [];
  const tableResult = extractTables(pages);

  if (tableResult.tables.length > 0) {
    warnings.push(
      `${tableResult.tables.length} table(s) were detected and preserved as pipe-delimited rows. Check the table text in review.`,
    );
  }

  for (const page of tableResult.pages) {
    for (const rawLine of normaliseText(page.text).split("\n")) {
      const line = rawLine.trim();
      if (isNoiseLine(line)) continue;
      lines.push({ text: line, page: page.pageNumber });
    }
  }

  if (lines.length === 0) {
    return {
      title: options.title,
      subject: options.subject,
      examType: options.examType,
      durationMinutes: options.durationMinutes,
      questions: [],
      warnings: ["No text could be extracted from the PDF."],
    };
  }

  const answerHeaderIndex = lines.findIndex((line) => ANSWER_HEADER.test(line.text));
  const body = answerHeaderIndex >= 0 ? lines.slice(0, answerHeaderIndex) : lines;
  const keyLines =
    answerHeaderIndex >= 0 ? lines.slice(answerHeaderIndex + 1).map((line) => line.text) : [];

  const answers = parseAnswerKey(keyLines, warnings);
  const blocks: RawQuestion[] = [];
  let current: RawQuestion | null = null;
  let currentSection: string | undefined;

  for (const { text, page } of body) {
    const sectionMatch = SECTION_HEADER.exec(text);
    if (sectionMatch && !QUESTION_START.test(text)) {
      currentSection = text;
      continue;
    }

    const questionMatch = QUESTION_START.exec(text);
    if (questionMatch) {
      const number = Number(questionMatch[1]);
      if (number >= 1 && number <= 400) {
        if (current) blocks.push(current);
        current = {
          number: String(number),
          lines: questionMatch[2] ? [questionMatch[2]] : [],
          page,
          section: currentSection,
        };
        continue;
      }
    }

    if (current) {
      current.lines.push(text);
    }
  }

  if (current) blocks.push(current);

  const questions = blocks.map((block) =>
    parseQuestion(block, answers.get(block.number), options, warnings),
  );

  const missingKeys = questions.filter((question) => {
    if (question.correctLabels.length > 0) return false;
    if (Array.isArray(question.correctAnswer)) return question.correctAnswer.length === 0;
    return (
      question.correctAnswer === "" ||
      question.correctAnswer === null ||
      question.correctAnswer === undefined
    );
  }).length;

  if (questions.length === 0) {
    warnings.unshift(
      "No numbered questions were detected. The PDF may be scanned, image-only, or use an unsupported numbering style.",
    );
  } else {
    if (answerHeaderIndex < 0) {
      warnings.unshift(
        missingKeys > 0
          ? "No answer key section was detected. Add correct answers in review."
          : "No separate answer key section was detected; inline answers were used. Verify them in review.",
      );
    } else if (missingKeys > 0) {
      warnings.push(`${missingKeys} question(s) are missing an answer key entry.`);
    }
  }

  return {
    title: detectTitle(
      body.map((line) => line.text),
      options.title,
    ),
    subject: options.subject,
    examType: options.examType,
    durationMinutes: detectDuration(body.map((line) => line.text)) ?? options.durationMinutes,
    questions,
    warnings,
    meta: {
      mode: "typed",
      tableCount: tableResult.tables.length,
    },
  };
}
