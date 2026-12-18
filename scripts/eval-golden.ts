import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  aggregateEval,
  evaluateCase,
  evaluateReviewGate,
  type CaseEvalResult,
  type ParsedQuestion,
} from "@examforge/core";
import { ImportError, ingestPdf } from "../apps/web/src/lib/import/pipeline";
import {
  buildCorpusDefinitions,
  corpusStats,
  generateGoldenCorpus,
  toGoldenCase,
  type CorpusCaseDefinition,
} from "./golden-corpus";

interface CaseRun {
  definition: CorpusCaseDefinition;
  result: CaseEvalResult;
  error?: string;
  lowConfidenceFlagged: number;
  missingAnswersFlagged: number;
  verificationFlagged: number;
  verificationRan: boolean;
  mode: string | null;
  twoColumnDetected: boolean;
  diagramAssets: number;
  tableCount: number;
  provider: string | null;
}

const VISION_KINDS = new Set(["scanned", "handwritten"]);

function delay(ms: number): Promise<void> {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function answerMissing(question: ParsedQuestion): boolean {
  if (Array.isArray(question.correctAnswer)) return question.correctAnswer.length === 0;
  if (typeof question.correctAnswer === "number") return !Number.isFinite(question.correctAnswer);
  return String(question.correctAnswer ?? "").trim().length === 0;
}

async function ingestWithRetry(
  buffer: ArrayBuffer,
  definition: CorpusCaseDefinition,
): Promise<Awaited<ReturnType<typeof ingestPdf>>> {
  const maxAttempts = VISION_KINDS.has(definition.kind) ? 4 : 1;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await ingestPdf(buffer, {
        storeAsset: async (asset) => `eval/${definition.id}/${asset.key}.png`,
      });
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        const retryable =
          !(error instanceof ImportError) || ["ocr_failed", "import_failed"].includes(error.code);
        if (!retryable) break;
        console.warn(
          `  retrying ${definition.id} after: ${error instanceof Error ? error.message : String(error)}`,
        );
        await delay(attempt * 8000);
      }
    }
  }

  throw lastError;
}

function categoryRows(runs: CaseRun[]) {
  const categories = Array.from(new Set(runs.map((run) => run.definition.category)));
  return categories.map((category) => {
    const rows = runs.filter((run) => run.definition.category === category);
    const expected = rows.reduce((sum, row) => sum + row.result.expectedCount, 0);
    const actual = rows.reduce((sum, row) => sum + row.result.actualCount, 0);
    const matched = rows.reduce((sum, row) => sum + row.result.matchedCount, 0);
    const answerCorrect = rows.reduce((sum, row) => sum + row.result.answerKeyCorrect, 0);
    const fullyCorrect = rows.reduce((sum, row) => sum + row.result.fullyCorrect, 0);
    const recall = expected > 0 ? matched / expected : 0;
    const precision = actual > 0 ? Math.min(1, matched / actual) : 0;
    return {
      category,
      pdfs: rows.length,
      expected,
      actual,
      recall,
      precision,
      f1: recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0,
      answerKeyAccuracy: expected > 0 ? answerCorrect / expected : 0,
      editRateProxy: expected > 0 ? (expected - fullyCorrect) / expected : 0,
      errors: rows.filter((row) => row.error).length,
    };
  });
}

function buildReport(runs: CaseRun[], generatedAt: string): string {
  const definitions = runs.map((run) => run.definition);
  const stats = corpusStats(definitions);
  const results = runs.map((run) => run.result);
  const summary = aggregateEval(results);
  const categories = categoryRows(runs);
  const visionCases = runs.filter((run) => VISION_KINDS.has(run.definition.kind));
  const typedCases = runs.filter((run) => !VISION_KINDS.has(run.definition.kind));
  const typedExpected = typedCases.reduce((sum, run) => sum + run.result.expectedCount, 0);
  const typedMatched = typedCases.reduce((sum, run) => sum + run.result.matchedCount, 0);
  const typedActual = typedCases.reduce((sum, run) => sum + run.result.actualCount, 0);
  const visionExpected = visionCases.reduce((sum, run) => sum + run.result.expectedCount, 0);
  const visionMatched = visionCases.reduce((sum, run) => sum + run.result.matchedCount, 0);
  const visionActual = visionCases.reduce((sum, run) => sum + run.result.actualCount, 0);
  const totalLowConfidence = runs.reduce((sum, run) => sum + run.lowConfidenceFlagged, 0);
  const totalMissingAnswers = runs.reduce((sum, run) => sum + run.missingAnswersFlagged, 0);
  const totalVerificationFlagged = runs.reduce((sum, run) => sum + run.verificationFlagged, 0);
  const twoColumnRuns = runs.filter((run) => run.definition.kind === "two-column");
  const diagramRuns = runs.filter((run) => run.definition.kind === "diagram");
  const tableRuns = runs.filter((run) => run.definition.kind === "table");
  const failed = runs.filter((run) => run.error);
  const needingReview = runs.filter(
    (run) =>
      !run.error &&
      (run.result.editRateProxy > 0 || run.lowConfidenceFlagged > 0 || run.verificationFlagged > 0),
  );

  const lines: string[] = [];
  lines.push("# ExamForge Ingestion Golden-Corpus Evaluation");
  lines.push("");
  lines.push(`Generated: ${generatedAt}`);
  lines.push("");
  lines.push("## Corpus");
  lines.push("");
  lines.push(`- PDFs: ${stats.pdfs}`);
  lines.push(`- Expected questions: ${stats.questions}`);
  lines.push(
    `- Categories: ${Object.entries(stats.byCategory)
      .map(([category, count]) => `${category} (${count})`)
      .join(", ")}`,
  );
  lines.push("");
  lines.push("## Method");
  lines.push("");
  lines.push(
    "- The PDFs are generated deterministically by `scripts/generate-golden-corpus.ts` using `pdf-lib` for typed layouts and `@napi-rs/canvas` for scanned/handwritten page images.",
  );
  lines.push(
    "- Typed categories run with Gemini disabled to isolate deterministic layout reflow, table detection, answer-key parsing and heuristic scoring.",
  );
  lines.push(
    "- Scanned and handwritten categories run through Gemini vision transcription plus the second-model verification pass when `GEMINI_API_KEY` is configured.",
  );
  lines.push(
    "- Question recall/precision compare extracted question numbers and prompt prefixes against the expected corpus; answer-key accuracy compares normalized answers; edit-rate proxy is the share of expected questions that would need review.",
  );
  lines.push("");
  lines.push("## Overall metrics");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("| --- | --- |");
  lines.push(`| Cases / PDFs | ${summary.cases} |`);
  lines.push(
    `| Expected / actual questions | ${summary.expectedQuestions} / ${summary.actualQuestions} |`,
  );
  lines.push(`| Question recall | ${percent(summary.questionRecall)} |`);
  lines.push(`| Question precision | ${percent(summary.questionPrecision)} |`);
  lines.push(`| Question F1 | ${summary.questionF1.toFixed(3)} |`);
  lines.push(`| Answer-key accuracy | ${percent(summary.answerKeyAccuracy)} |`);
  lines.push(`| Edit-rate proxy | ${percent(summary.editRateProxy)} |`);
  lines.push("");
  lines.push("### Typed heuristic slice vs vision slice");
  lines.push("");
  lines.push("| Slice | PDFs | Expected | Actual | Recall | Precision |");
  lines.push("| --- | ---: | ---: | ---: | ---: | ---: |");
  const typedRecall = typedExpected > 0 ? typedMatched / typedExpected : 0;
  const typedPrecision = typedActual > 0 ? Math.min(1, typedMatched / typedActual) : 0;
  const visionRecall = visionExpected > 0 ? visionMatched / visionExpected : 0;
  const visionPrecision = visionActual > 0 ? Math.min(1, visionMatched / visionActual) : 0;
  lines.push(
    `| Typed (deterministic heuristic) | ${typedCases.length} | ${typedExpected} | ${typedActual} | ${percent(typedRecall)} | ${percent(typedPrecision)} |`,
  );
  lines.push(
    `| Scanned + handwritten (vision) | ${visionCases.length} | ${visionExpected} | ${visionActual} | ${percent(visionRecall)} | ${percent(visionPrecision)} |`,
  );
  lines.push("");
  lines.push("## Metrics by category");
  lines.push("");
  lines.push(
    "| Category | PDFs | Expected | Actual | Recall | Precision | F1 | Answer accuracy | Edit-rate proxy | Errors |",
  );
  lines.push("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const row of categories) {
    lines.push(
      `| ${row.category} | ${row.pdfs} | ${row.expected} | ${row.actual} | ${percent(row.recall)} | ${percent(row.precision)} | ${row.f1.toFixed(3)} | ${percent(row.answerKeyAccuracy)} | ${percent(row.editRateProxy)} | ${row.errors} |`,
    );
  }
  lines.push("");
  lines.push("## Robust-ingestion diagnostics");
  lines.push("");
  lines.push(
    `- Two-column pages reflowed correctly: ${twoColumnRuns.filter((run) => run.twoColumnDetected).length}/${twoColumnRuns.length}`,
  );
  lines.push(
    `- Table papers with at least one detected table: ${tableRuns.filter((run) => run.tableCount > 0).length}/${tableRuns.length}`,
  );
  lines.push(
    `- Diagram papers with extracted figure assets: ${diagramRuns.filter((run) => run.diagramAssets > 0).length}/${diagramRuns.length}`,
  );
  lines.push(`- Review gate low-confidence flags: ${totalLowConfidence}`);
  lines.push(`- Missing answer-key flags: ${totalMissingAnswers}`);
  lines.push(
    `- Second-model verification runs: ${runs.filter((run) => run.verificationRan).length}/${visionCases.length} vision cases`,
  );
  lines.push(`- Second-model verification flags: ${totalVerificationFlagged}`);
  lines.push("");
  lines.push("## Cases needing review");
  lines.push("");
  if (failed.length === 0 && needingReview.length === 0) {
    lines.push(
      "None. All golden cases matched their expected questions, answers and review-gate expectations.",
    );
  } else {
    lines.push("| Case | Category | Gate flags | Verifier flags | Edit-rate proxy | Notes |");
    lines.push("| --- | --- | ---: | ---: | ---: | --- |");
    for (const run of [...failed, ...needingReview.filter((run) => !run.error)]) {
      const issues = run.result.details
        .filter((detail) => detail.needsEdit)
        .map((detail) => `Q${detail.number}: ${detail.issue ?? "needs review"}`)
        .slice(0, 4)
        .join("; ");
      const notes = run.error
        ? `FAILED: ${run.error}`
        : [
            issues,
            run.lowConfidenceFlagged > 0
              ? `${run.lowConfidenceFlagged} low-confidence question(s)`
              : "",
            run.missingAnswersFlagged > 0 ? `${run.missingAnswersFlagged} missing answer(s)` : "",
            run.verificationFlagged > 0 ? `${run.verificationFlagged} verifier flag(s)` : "",
          ]
            .filter(Boolean)
            .join("; ");
      lines.push(
        `| ${run.definition.id} | ${run.definition.category} | ${run.lowConfidenceFlagged + run.missingAnswersFlagged} | ${run.verificationFlagged} | ${percent(run.result.editRateProxy)} | ${notes} |`,
      );
    }
  }
  lines.push("");
  lines.push("## All cases");
  lines.push("");
  lines.push(
    "| Case | Category | Mode | Expected | Actual | Recall | Answer accuracy | Edit-rate proxy | Errors/flags |",
  );
  lines.push("| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |");
  for (const run of runs) {
    const flags: string[] = [];
    if (run.error) flags.push("failed");
    if (run.lowConfidenceFlagged > 0) flags.push(`${run.lowConfidenceFlagged} low confidence`);
    if (run.missingAnswersFlagged > 0) flags.push(`${run.missingAnswersFlagged} missing answer`);
    if (run.verificationFlagged > 0) flags.push(`${run.verificationFlagged} verifier`);
    lines.push(
      `| ${run.definition.id} | ${run.definition.category} | ${run.mode ?? "-"} | ${run.result.expectedCount} | ${run.result.actualCount} | ${percent(run.result.questionRecall)} | ${percent(run.result.answerKeyAccuracy)} | ${percent(run.result.editRateProxy)} | ${flags.join(", ") || "-"} |`,
    );
  }
  lines.push("");
  lines.push("## Reproduce");
  lines.push("");
  lines.push("```bash");
  lines.push("npm run eval:golden");
  lines.push("```");
  lines.push("");
  lines.push(
    "The generated PDF fixtures live under `eval/golden-corpus/` and are regenerated on each run.",
  );
  lines.push("");
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const corpusDirectory = resolve(
    args.includes("--corpus")
      ? (args[args.indexOf("--corpus") + 1] ?? "eval/golden-corpus")
      : "eval/golden-corpus",
  );
  const reportPath = resolve(
    args.includes("--report")
      ? (args[args.indexOf("--report") + 1] ?? "docs/ingestion-eval-report.md")
      : "docs/ingestion-eval-report.md",
  );

  const definitions = buildCorpusDefinitions();
  console.log(`Generating ${definitions.length} golden PDFs in ${corpusDirectory} ...`);
  const generated = await generateGoldenCorpus(corpusDirectory, definitions);
  const realGeminiKey = process.env.GEMINI_API_KEY;

  const runs: CaseRun[] = [];
  let visionCount = 0;

  for (const { definition, filePath } of generated) {
    const usesVision = VISION_KINDS.has(definition.kind);
    if (usesVision) {
      if (realGeminiKey) process.env.GEMINI_API_KEY = realGeminiKey;
      else delete process.env.GEMINI_API_KEY;
      if (visionCount > 0) await delay(2500);
      visionCount += 1;
    } else {
      delete process.env.GEMINI_API_KEY;
    }

    const buffer = await readFile(filePath);
    const arrayBuffer = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;
    const golden = toGoldenCase(definition);

    try {
      const ingested = await ingestWithRetry(arrayBuffer, definition);
      const questions = ingested.document.questions;
      const gate = evaluateReviewGate(questions);
      const result = evaluateCase(golden, questions);
      const meta = ingested.document.meta;
      const run: CaseRun = {
        definition,
        result,
        lowConfidenceFlagged: gate.lowConfidence.length,
        missingAnswersFlagged: questions.filter(answerMissing).length,
        verificationFlagged: meta?.verification?.discrepancies ?? 0,
        verificationRan: Boolean(meta?.verification),
        mode: meta?.mode ?? ingested.extraction.mode,
        twoColumnDetected: ingested.extraction.richPages.some((page) => page.twoColumn),
        diagramAssets: ingested.extraction.diagrams.length,
        tableCount: meta?.tableCount ?? 0,
        provider: ingested.provider,
      };
      runs.push(run);
      console.log(
        `${definition.id}: ${result.actualCount}/${result.expectedCount} questions, answer ${percent(result.answerKeyAccuracy)}, edit ${percent(result.editRateProxy)}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const result = evaluateCase(golden, []);
      runs.push({
        definition,
        result,
        error: message,
        lowConfidenceFlagged: 0,
        missingAnswersFlagged: 0,
        verificationFlagged: 0,
        verificationRan: false,
        mode: null,
        twoColumnDetected: false,
        diagramAssets: 0,
        tableCount: 0,
        provider: null,
      });
      console.error(`${definition.id}: FAILED - ${message}`);
    }
  }

  if (realGeminiKey) process.env.GEMINI_API_KEY = realGeminiKey;

  const report = buildReport(runs, new Date().toISOString().slice(0, 10));
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(reportPath, report, "utf8");

  const summary = aggregateEval(runs.map((run) => run.result));
  console.log("");
  console.log(
    JSON.stringify(
      {
        report: reportPath,
        cases: summary.cases,
        recall: Number(summary.questionRecall.toFixed(3)),
        precision: Number(summary.questionPrecision.toFixed(3)),
        f1: Number(summary.questionF1.toFixed(3)),
        answerKeyAccuracy: Number(summary.answerKeyAccuracy.toFixed(3)),
        editRateProxy: Number(summary.editRateProxy.toFixed(3)),
        failures: runs.filter((run) => run.error).length,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
