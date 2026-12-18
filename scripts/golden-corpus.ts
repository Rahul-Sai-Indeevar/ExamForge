import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { GoldenCase, GoldenExpectedQuestion, QuestionType } from "@examforge/core";

export type CorpusKind =
  | "typed"
  | "two-column"
  | "table"
  | "diagram"
  | "answer-key"
  | "missing-key"
  | "scanned"
  | "handwritten";

export type KeyFormat =
  | "inline"
  | "end-list"
  | "table-key"
  | "option-label"
  | "compact"
  | "mixed"
  | "none"
  | "partial-inline";

export interface CorpusQuestion {
  number: string;
  prompt: string;
  type: QuestionType;
  options?: string[];
  answer: string;
  table?: { headers: string[]; rows: string[][] };
  diagram?: boolean;
}

export interface CorpusCaseDefinition {
  id: string;
  category: string;
  kind: CorpusKind;
  title: string;
  keyFormat: KeyFormat;
  questions: CorpusQuestion[];
}

const LABELS = ["A", "B", "C", "D", "E"];

function choice(
  number: string,
  prompt: string,
  options: string[],
  answer: string,
  type: QuestionType = "single_choice",
): CorpusQuestion {
  return { number, prompt, type, options, answer };
}

function numeric(number: string, prompt: string, answer: string): CorpusQuestion {
  return { number, prompt, type: "numeric", answer };
}

function short(number: string, prompt: string, answer: string): CorpusQuestion {
  return { number, prompt, type: "short_answer", answer };
}

const choicePool: Array<{ prompt: string; options: string[]; answer: string }> = [
  {
    prompt: "Which planet is known as the Red Planet?",
    options: ["Venus", "Mars", "Jupiter", "Mercury"],
    answer: "B",
  },
  {
    prompt: "Which is the SI unit of force?",
    options: ["Joule", "Newton", "Watt", "Pascal"],
    answer: "B",
  },
  {
    prompt: "Which is the largest ocean on Earth?",
    options: ["Atlantic", "Indian", "Pacific", "Arctic"],
    answer: "C",
  },
  {
    prompt: "Which gas do plants absorb for photosynthesis?",
    options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Argon"],
    answer: "C",
  },
  {
    prompt: "What is 9 x 6?",
    options: ["54", "56", "45", "63"],
    answer: "A",
  },
  {
    prompt: "Which is the chemical symbol for gold?",
    options: ["Go", "Gd", "Au", "Ag"],
    answer: "C",
  },
  {
    prompt: "Which of these is a prime number?",
    options: ["4", "6", "9", "7"],
    answer: "D",
  },
  {
    prompt: "What is the freezing point of water at 1 atm?",
    options: ["0 C", "10 C", "50 C", "100 C"],
    answer: "A",
  },
];

const numericPool: Array<{ prompt: string; answer: string }> = [
  { prompt: "What is 7 x 8?", answer: "56" },
  { prompt: "What is 81 divided by 9?", answer: "9" },
  { prompt: "What is 15 + 27?", answer: "42" },
  { prompt: "What is the square root of 64?", answer: "8" },
  { prompt: "What is 12 x 5?", answer: "60" },
  { prompt: "What is 100 - 37?", answer: "63" },
  { prompt: "What is 144 divided by 12?", answer: "12" },
  { prompt: "What is 25 + 19?", answer: "44" },
];

const shortPool: Array<{ prompt: string; answer: string }> = [
  { prompt: "Name the gas plants absorb for photosynthesis.", answer: "carbon dioxide" },
  { prompt: "What is the capital of Japan?", answer: "Tokyo" },
  { prompt: "Name the process by which plants make food.", answer: "photosynthesis" },
  { prompt: "What force pulls objects toward Earth?", answer: "gravity" },
  { prompt: "What is the chemical formula for water?", answer: "H2O" },
  { prompt: "Name the largest planet in our solar system.", answer: "Jupiter" },
  { prompt: "Name the organ that pumps blood.", answer: "heart" },
  { prompt: "Name the unit of electric current.", answer: "ampere" },
];

const multiPool: Array<{ prompt: string; options: string[]; answer: string }> = [
  { prompt: "Select the prime numbers.", options: ["2", "4", "5", "6"], answer: "A, C" },
  { prompt: "Select the even numbers.", options: ["3", "4", "8", "9"], answer: "B, C" },
  { prompt: "Select the mammals.", options: ["Whale", "Shark", "Bat", "Trout"], answer: "A, C" },
  {
    prompt: "Select the renewable energy sources.",
    options: ["Coal", "Solar", "Wind", "Diesel"],
    answer: "B, C",
  },
];

const twoOptionPool: Array<{ prompt: string; options: string[]; answer: string }> = [
  { prompt: "Which is heavier: 1 kg or 500 g?", options: ["1 kg", "500 g"], answer: "A" },
  { prompt: "Is 0 an even number?", options: ["Yes", "No"], answer: "A" },
  { prompt: "Which is larger: 3/4 or 1/2?", options: ["3/4", "1/2"], answer: "A" },
  { prompt: "Can a triangle have two right angles?", options: ["Yes", "No"], answer: "B" },
  { prompt: "Which is a mammal: whale or shark?", options: ["Whale", "Shark"], answer: "A" },
  { prompt: "Does ice float on water?", options: ["Yes", "No"], answer: "A" },
  { prompt: "Which is hotter: 30 C or 20 C?", options: ["30 C", "20 C"], answer: "A" },
  { prompt: "Is 17 a prime number?", options: ["Yes", "No"], answer: "A" },
  { prompt: "Which is longer: 1 m or 90 cm?", options: ["1 m", "90 cm"], answer: "A" },
  { prompt: "Can sound travel in vacuum?", options: ["Yes", "No"], answer: "B" },
  {
    prompt: "Which has more sides: square or triangle?",
    options: ["Square", "Triangle"],
    answer: "A",
  },
  { prompt: "Is the sun a star?", options: ["Yes", "No"], answer: "A" },
];

const tablePool: Array<{
  prompt: string;
  headers: string[];
  rows: string[][];
  answer: string;
}> = [
  {
    prompt: "Use the table to find y when x is 3.",
    headers: ["x", "y"],
    rows: [
      ["1", "4"],
      ["3", "12"],
      ["5", "20"],
    ],
    answer: "12",
  },
  {
    prompt: "Use the table to find the price of a Book.",
    headers: ["Item", "Price"],
    rows: [
      ["Pen", "10"],
      ["Book", "40"],
      ["Bag", "120"],
    ],
    answer: "40",
  },
  {
    prompt: "Use the table to find the temperature on Tuesday.",
    headers: ["Day", "Temperature"],
    rows: [
      ["Mon", "22"],
      ["Tue", "25"],
      ["Wed", "19"],
    ],
    answer: "25",
  },
  {
    prompt: "Use the table to find the sides of a Pentagon.",
    headers: ["Shape", "Sides"],
    rows: [
      ["Triangle", "3"],
      ["Square", "4"],
      ["Pentagon", "5"],
    ],
    answer: "5",
  },
  {
    prompt: "Use the table to find the highest score.",
    headers: ["Student", "Score"],
    rows: [
      ["Asha", "78"],
      ["Ravi", "85"],
      ["Meera", "91"],
    ],
    answer: "91",
  },
];

const diagramPrompts: Array<{ prompt: string; options: string[]; answer: string }> = [
  {
    prompt: "The diagram shows a right triangle. Which side is the longest?",
    options: ["Hypotenuse", "Base", "Height"],
    answer: "A",
  },
  {
    prompt: "In the diagram, which shape is shaded?",
    options: ["Circle", "Square", "Triangle"],
    answer: "B",
  },
  {
    prompt: "The figure shows a force arrow. What does it represent?",
    options: ["Speed", "Force", "Mass"],
    answer: "B",
  },
  {
    prompt: "Look at the circuit diagram. Which component supplies energy?",
    options: ["Bulb", "Switch", "Battery"],
    answer: "C",
  },
];

export function buildCorpusDefinitions(): CorpusCaseDefinition[] {
  const definitions: CorpusCaseDefinition[] = [];

  for (let index = 0; index < 8; index += 1) {
    const choiceItem = choicePool[index]!;
    const numericItem = numericPool[index]!;
    const shortItem = shortPool[index]!;
    const questions: CorpusQuestion[] = [
      choice("1", choiceItem.prompt, choiceItem.options, choiceItem.answer),
      numeric("2", numericItem.prompt, numericItem.answer),
      short("3", shortItem.prompt, shortItem.answer),
    ];
    if (index % 2 === 0) {
      const multiItem = multiPool[index / 2]!;
      questions.push(
        choice("4", multiItem.prompt, multiItem.options, multiItem.answer, "multi_choice"),
      );
    }
    definitions.push({
      id: `typed-${String(index + 1).padStart(2, "0")}`,
      category: "typed-basic",
      kind: "typed",
      title: `Typed Practice Paper ${index + 1}`,
      keyFormat: index % 3 === 0 ? "inline" : index % 3 === 1 ? "end-list" : "option-label",
      questions,
    });
  }

  for (let index = 0; index < 6; index += 1) {
    const questions: CorpusQuestion[] = Array.from({ length: 4 }, (_, offset) => {
      const item = twoOptionPool[(index * 4 + offset) % twoOptionPool.length]!;
      return choice(String(offset + 1), item.prompt, item.options, item.answer);
    });
    definitions.push({
      id: `two-column-${String(index + 1).padStart(2, "0")}`,
      category: "two-column",
      kind: "two-column",
      title: `Two Column Paper ${index + 1}`,
      keyFormat: index % 2 === 0 ? "end-list" : "inline",
      questions,
    });
  }

  for (let index = 0; index < 5; index += 1) {
    const item = tablePool[index]!;
    const choiceItem = choicePool[(index + 2) % choicePool.length]!;
    const numericItem = numericPool[(index + 4) % numericPool.length]!;
    const questions: CorpusQuestion[] = [
      {
        number: "1",
        prompt: item.prompt,
        type: "numeric",
        answer: item.answer,
        table: { headers: item.headers, rows: item.rows },
      },
      choice("2", choiceItem.prompt, choiceItem.options, choiceItem.answer),
      numeric("3", numericItem.prompt, numericItem.answer),
    ];
    definitions.push({
      id: `table-${String(index + 1).padStart(2, "0")}`,
      category: "tables",
      kind: "table",
      title: `Table Paper ${index + 1}`,
      keyFormat: index % 2 === 0 ? "end-list" : "table-key",
      questions,
    });
  }

  for (let index = 0; index < 4; index += 1) {
    const diagramItem = diagramPrompts[index]!;
    const shortItem = shortPool[(index + 3) % shortPool.length]!;
    const choiceItem = choicePool[(index + 5) % choicePool.length]!;
    const questions: CorpusQuestion[] = [
      {
        ...choice("1", diagramItem.prompt, diagramItem.options, diagramItem.answer),
        diagram: true,
      },
      short("2", shortItem.prompt, shortItem.answer),
      choice("3", choiceItem.prompt, choiceItem.options, choiceItem.answer),
    ];
    definitions.push({
      id: `diagram-${String(index + 1).padStart(2, "0")}`,
      category: "diagrams",
      kind: "diagram",
      title: `Diagram Paper ${index + 1}`,
      keyFormat: "end-list",
      questions,
    });
  }

  definitions.push(
    {
      id: "answer-key-01",
      category: "answer-key-formats",
      kind: "answer-key",
      title: "Physics Option Label Paper",
      keyFormat: "option-label",
      questions: [
        choice("1", choicePool[1]!.prompt, choicePool[1]!.options, choicePool[1]!.answer),
        numeric("2", numericPool[0]!.prompt, numericPool[0]!.answer),
        short("3", shortPool[0]!.prompt, shortPool[0]!.answer),
      ],
    },
    {
      id: "answer-key-02",
      category: "answer-key-formats",
      kind: "answer-key",
      title: "Maths Compact Paper",
      keyFormat: "compact",
      questions: [
        choice("1", choicePool[2]!.prompt, choicePool[2]!.options, choicePool[2]!.answer),
        numeric("2", numericPool[1]!.prompt, numericPool[1]!.answer),
        choice("3", choicePool[3]!.prompt, choicePool[3]!.options, choicePool[3]!.answer),
      ],
    },
    {
      id: "answer-key-03",
      category: "answer-key-formats",
      kind: "answer-key",
      title: "Science Table Key Paper",
      keyFormat: "table-key",
      questions: [
        choice("1", choicePool[4]!.prompt, choicePool[4]!.options, choicePool[4]!.answer),
        choice(
          "2",
          multiPool[1]!.prompt,
          multiPool[1]!.options,
          multiPool[1]!.answer,
          "multi_choice",
        ),
        numeric("3", numericPool[2]!.prompt, numericPool[2]!.answer),
        short("4", shortPool[1]!.prompt, shortPool[1]!.answer),
      ],
    },
    {
      id: "answer-key-04",
      category: "answer-key-formats",
      kind: "answer-key",
      title: "General Mixed Key Paper",
      keyFormat: "mixed",
      questions: [
        choice("1", choicePool[5]!.prompt, choicePool[5]!.options, choicePool[5]!.answer),
        numeric("2", numericPool[3]!.prompt, numericPool[3]!.answer),
        short("3", shortPool[2]!.prompt, shortPool[2]!.answer),
        choice("4", choicePool[6]!.prompt, choicePool[6]!.options, choicePool[6]!.answer),
      ],
    },
  );

  definitions.push(
    {
      id: "missing-key-01",
      category: "missing-key",
      kind: "missing-key",
      title: "Paper Without Answer Key",
      keyFormat: "none",
      questions: [
        choice("1", choicePool[0]!.prompt, choicePool[0]!.options, ""),
        numeric("2", numericPool[4]!.prompt, ""),
        short("3", shortPool[4]!.prompt, ""),
      ],
    },
    {
      id: "missing-key-02",
      category: "missing-key",
      kind: "missing-key",
      title: "Paper With Partial Inline Answers",
      keyFormat: "partial-inline",
      questions: [
        choice("1", choicePool[1]!.prompt, choicePool[1]!.options, "B"),
        numeric("2", numericPool[5]!.prompt, ""),
        short("3", shortPool[5]!.prompt, ""),
      ],
    },
    {
      id: "missing-key-03",
      category: "missing-key",
      kind: "missing-key",
      title: "Math Paper Missing Key",
      keyFormat: "none",
      questions: [
        numeric("1", numericPool[6]!.prompt, ""),
        choice("2", choicePool[7]!.prompt, choicePool[7]!.options, ""),
        short("3", shortPool[6]!.prompt, ""),
      ],
    },
  );

  for (let index = 0; index < 3; index += 1) {
    definitions.push({
      id: `scanned-${String(index + 1).padStart(2, "0")}`,
      category: "scanned",
      kind: "scanned",
      title: `Scanned Science Paper ${index + 1}`,
      keyFormat: index === 0 ? "inline" : "end-list",
      questions: [
        choice(
          "1",
          choicePool[(index + 1) % choicePool.length]!.prompt,
          choicePool[(index + 1) % choicePool.length]!.options,
          choicePool[(index + 1) % choicePool.length]!.answer,
        ),
        numeric("2", numericPool[index + 1]!.prompt, numericPool[index + 1]!.answer),
        short("3", shortPool[index + 1]!.prompt, shortPool[index + 1]!.answer),
      ],
    });
    definitions.push({
      id: `handwritten-${String(index + 1).padStart(2, "0")}`,
      category: "handwritten",
      kind: "handwritten",
      title: `Handwritten Notes Paper ${index + 1}`,
      keyFormat: index === 0 ? "inline" : "end-list",
      questions: [
        choice(
          "1",
          choicePool[(index + 4) % choicePool.length]!.prompt,
          choicePool[(index + 4) % choicePool.length]!.options,
          choicePool[(index + 4) % choicePool.length]!.answer,
        ),
        numeric("2", numericPool[index + 4]!.prompt, numericPool[index + 4]!.answer),
        short("3", shortPool[index + 3]!.prompt, shortPool[index + 3]!.answer),
      ],
    });
  }

  return definitions;
}

export function corpusStats(definitions: CorpusCaseDefinition[]): {
  pdfs: number;
  questions: number;
  byCategory: Record<string, number>;
} {
  const byCategory: Record<string, number> = {};
  for (const definition of definitions) {
    byCategory[definition.category] = (byCategory[definition.category] ?? 0) + 1;
  }
  return {
    pdfs: definitions.length,
    questions: definitions.reduce((sum, definition) => sum + definition.questions.length, 0),
    byCategory,
  };
}

function formatKeyAnswer(question: CorpusQuestion): string {
  if (question.type === "multi_choice") return question.answer;
  return question.answer;
}

function showsInlineAnswer(definition: CorpusCaseDefinition, index: number): boolean {
  if (definition.keyFormat === "inline") return true;
  if (definition.keyFormat === "mixed") return index % 2 === 0;
  if (definition.keyFormat === "partial-inline") return index === 0;
  return false;
}

function hasEndKey(definition: CorpusCaseDefinition): boolean {
  return ["end-list", "table-key", "option-label", "compact", "mixed"].includes(
    definition.keyFormat,
  );
}

function questionTextLines(question: CorpusQuestion, includeInline: boolean): string[] {
  const lines = [`${question.number}. ${question.prompt}`];
  if (question.options) {
    question.options.forEach((option, index) => {
      lines.push(`${LABELS[index]}. ${option}`);
    });
  }
  if (includeInline) lines.push(`Answer: ${formatKeyAnswer(question)}`);
  return lines;
}

function asAscii(value: string): string {
  return value
    .replace(/[–—]/g, "-")
    .replace(/[×]/g, "x")
    .replace(/[°]/g, " C")
    .replace(/[^\x20-\x7e]/g, "");
}

async function drawQuestionTable(
  page: PDFPage,
  font: PDFFont,
  question: CorpusQuestion,
  y: number,
): Promise<number> {
  if (!question.table) return y;
  const columns = [70, 230, 390];
  const rows = [question.table.headers, ...question.table.rows];
  let cursor = y;
  for (const row of rows) {
    row.forEach((cell, index) => {
      page.drawText(asAscii(cell), {
        x: columns[index] ?? 70 + index * 150,
        y: cursor,
        size: 10,
        font,
        color: rgb(0.05, 0.05, 0.05),
      });
    });
    cursor -= 16;
  }
  return cursor - 2;
}

async function drawAnswerKey(
  page: PDFPage,
  fonts: { regular: PDFFont; mono: PDFFont },
  definition: CorpusCaseDefinition,
  startY: number,
): Promise<number> {
  if (!hasEndKey(definition)) return startY;

  const header = definition.keyFormat === "option-label" ? "Answers" : "Answer Key";
  let y = startY - 6;
  page.drawText(header, {
    x: 50,
    y,
    size: 12,
    font: fonts.regular,
    color: rgb(0, 0, 0),
  });
  y -= 20;

  const keyQuestions = definition.questions.filter(
    (_, index) => !showsInlineAnswer(definition, index),
  );

  if (definition.keyFormat === "table-key") {
    const columns = [50, 160];
    page.drawText("Q", { x: columns[0]!, y, size: 10, font: fonts.mono });
    page.drawText("Answer", { x: columns[1]!, y, size: 10, font: fonts.mono });
    y -= 16;
    for (const question of keyQuestions) {
      const answer = question.options
        ? question.answer
            .split(",")
            .map((label) => `Option ${label.trim()}`)
            .join(", ")
        : question.answer;
      page.drawText(question.number, { x: columns[0]!, y, size: 10, font: fonts.mono });
      page.drawText(asAscii(answer), { x: columns[1]!, y, size: 10, font: fonts.mono });
      y -= 16;
    }
    return y;
  }

  if (definition.keyFormat === "compact") {
    const pieces = keyQuestions.map(
      (question) => `${question.number}-${formatKeyAnswer(question)}`,
    );
    page.drawText(asAscii(pieces.join("; ")), {
      x: 50,
      y,
      size: 10,
      font: fonts.regular,
      color: rgb(0, 0, 0),
    });
    return y - 16;
  }

  for (const question of keyQuestions) {
    let answer = formatKeyAnswer(question);
    if (definition.keyFormat === "option-label" && question.options) {
      answer = answer
        .split(",")
        .map((label) => `Option ${label.trim()}`)
        .join(", ");
    }
    page.drawText(asAscii(`${question.number}. ${answer}`), {
      x: 50,
      y,
      size: 10,
      font: fonts.regular,
      color: rgb(0, 0, 0),
    });
    y -= 16;
  }

  return y;
}

async function createDiagramPng(seed: number): Promise<Uint8Array> {
  const canvas = createCanvas(260, 170);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 260, 170);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 232, 142);
  ctx.strokeStyle = "#2563eb";
  ctx.fillStyle = "rgba(37, 99, 235, 0.15)";
  ctx.beginPath();
  ctx.moveTo(55, 125);
  ctx.lineTo(55, 45);
  ctx.lineTo(200, 125);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#b91c1c";
  ctx.beginPath();
  ctx.arc(190, 50, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111827";
  ctx.font = "18px Arial";
  ctx.fillText("A", 72, 60);
  ctx.fillText("B", 118, 148);
  ctx.fillText(`Fig ${seed + 1}`, 190, 55);
  return new Uint8Array(canvas.toBuffer("image/png"));
}

async function generateTypedPdf(definition: CorpusCaseDefinition): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);

  page.drawText(asAscii(definition.title), {
    x: 50,
    y: 796,
    size: 16,
    font: bold,
    color: rgb(0, 0, 0),
  });
  page.drawText("Time: 30 minutes", {
    x: 50,
    y: 774,
    size: 10,
    font: regular,
    color: rgb(0.25, 0.25, 0.25),
  });

  if (definition.kind === "two-column") {
    const half = Math.ceil(definition.questions.length / 2);
    const left = definition.questions.slice(0, half);
    const right = definition.questions.slice(half);
    const leftLines = left.flatMap((question, index) =>
      questionTextLines(question, showsInlineAnswer(definition, index)),
    );
    const rightLines = right.flatMap((question, index) =>
      questionTextLines(question, showsInlineAnswer(definition, index + half)),
    );
    const rows = Math.max(leftLines.length, rightLines.length);
    let y = 730;
    for (let row = 0; row < rows; row += 1) {
      if (leftLines[row]) {
        page.drawText(asAscii(leftLines[row]!), {
          x: 50,
          y,
          size: 10,
          font: regular,
          color: rgb(0.05, 0.05, 0.05),
        });
      }
      if (rightLines[row]) {
        page.drawText(asAscii(rightLines[row]!), {
          x: 320,
          y,
          size: 10,
          font: regular,
          color: rgb(0.05, 0.05, 0.05),
        });
      }
      y -= 24;
    }
    await drawAnswerKey(page, { regular, mono }, definition, y);
    return pdf.save();
  }

  let y = 736;
  for (let index = 0; index < definition.questions.length; index += 1) {
    const question = definition.questions[index]!;
    page.drawText(asAscii(`${question.number}. ${question.prompt}`), {
      x: 50,
      y,
      size: 11,
      font: regular,
      color: rgb(0.05, 0.05, 0.05),
    });
    y -= 18;

    if (question.table) {
      y = await drawQuestionTable(page, mono, question, y);
    }

    if (question.diagram) {
      const png = await createDiagramPng(index);
      const image = await pdf.embedPng(png);
      page.drawImage(image, { x: 370, y: y - 112, width: 190, height: 124 });
      y -= 126;
    }

    if (question.options) {
      question.options.forEach((option, optionIndex) => {
        page.drawText(asAscii(`${LABELS[optionIndex]}. ${option}`), {
          x: 68,
          y,
          size: 11,
          font: regular,
          color: rgb(0.05, 0.05, 0.05),
        });
        y -= 16;
      });
    }

    if (showsInlineAnswer(definition, index)) {
      page.drawText(asAscii(`Answer: ${formatKeyAnswer(question)}`), {
        x: 68,
        y,
        size: 10,
        font: regular,
        color: rgb(0.1, 0.1, 0.1),
      });
      y -= 16;
    }

    y -= 12;
  }

  await drawAnswerKey(page, { regular, mono }, definition, y);
  return pdf.save();
}

async function renderScanPng(
  definition: CorpusCaseDefinition,
  handwritten: boolean,
): Promise<Uint8Array> {
  const canvas = createCanvas(850, 1100);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 850, 1100);
  ctx.fillStyle = "#111111";

  const fontFamily = handwritten
    ? 'italic 27px "Segoe Script", "Comic Sans MS", cursive'
    : "27px Arial";
  ctx.font = fontFamily;
  ctx.fillText(asAscii(definition.title), 55, 85);

  ctx.font = handwritten ? 'italic 23px "Segoe Script", "Comic Sans MS", cursive' : "23px Arial";
  ctx.fillText("Time: 30 minutes", 55, 122);

  const lines: string[] = [];
  definition.questions.forEach((question, index) => {
    lines.push(...questionTextLines(question, showsInlineAnswer(definition, index)));
    lines.push("");
  });
  if (hasEndKey(definition)) {
    lines.push(definition.keyFormat === "option-label" ? "Answers" : "Answer Key");
    const keyQuestions = definition.questions.filter(
      (_, index) => !showsInlineAnswer(definition, index),
    );
    if (definition.keyFormat === "compact") {
      lines.push(
        keyQuestions
          .map((question) => `${question.number}-${formatKeyAnswer(question)}`)
          .join("; "),
      );
    } else {
      for (const question of keyQuestions) {
        let answer = formatKeyAnswer(question);
        if (definition.keyFormat === "option-label" && question.options) {
          answer = answer
            .split(",")
            .map((label) => `Option ${label.trim()}`)
            .join(", ");
        }
        lines.push(`${question.number}. ${answer}`);
      }
    }
  }

  let y = 178;
  ctx.font = handwritten ? 'italic 27px "Segoe Script", "Comic Sans MS", cursive' : "26px Arial";
  for (const line of lines) {
    if (line) ctx.fillText(asAscii(line), 55, y);
    y += line ? 44 : 22;
    if (y > 1040) break;
  }

  return new Uint8Array(canvas.toBuffer("image/png"));
}

async function generateScanPdf(definition: CorpusCaseDefinition): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const png = await renderScanPng(definition, definition.kind === "handwritten");
  const image = await pdf.embedPng(png);
  page.drawImage(image, { x: 0, y: 36, width: 595, height: 770 });
  return pdf.save();
}

export async function generateGoldenCorpus(
  outputDirectory: string,
  definitions: CorpusCaseDefinition[] = buildCorpusDefinitions(),
): Promise<Array<{ definition: CorpusCaseDefinition; filePath: string; bytes: number }>> {
  await mkdir(outputDirectory, { recursive: true });
  const results: Array<{ definition: CorpusCaseDefinition; filePath: string; bytes: number }> = [];

  for (const definition of definitions) {
    const bytes =
      definition.kind === "scanned" || definition.kind === "handwritten"
        ? await generateScanPdf(definition)
        : await generateTypedPdf(definition);
    const filePath = join(outputDirectory, `${definition.id}.pdf`);
    await writeFile(filePath, bytes);
    results.push({ definition, filePath, bytes: bytes.length });
  }

  return results;
}

export function toGoldenCase(definition: CorpusCaseDefinition): GoldenCase {
  const expected: GoldenExpectedQuestion[] = definition.questions.map((question) => {
    const answer =
      question.answer.trim() === ""
        ? ""
        : question.type === "numeric"
          ? Number(question.answer)
          : question.type === "multi_choice"
            ? question.answer
                .split(",")
                .map((label) => label.trim())
                .filter(Boolean)
            : question.answer;
    const words = question.prompt.split(/\s+/).slice(0, 4).join(" ");
    return {
      number: question.number,
      type: question.type,
      answer,
      promptContains: words,
      optionLabels: question.options
        ? question.options.map((_, index) => LABELS[index]!)
        : undefined,
    };
  });

  return {
    id: definition.id,
    category: definition.category,
    expected,
  };
}
