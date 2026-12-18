import "server-only";

import { parsePdfText, type ParsedDocument, type PdfPageText } from "@examforge/core";
import {
  extractPdfPages,
  type ExtractedDiagram,
  type ExtractedPdf,
  type IngestionMode,
} from "./extract";
import { structureWithGemini } from "./gemini";
import { InlineBudgetExceededError, ensureInlineBudget } from "./handoff";
import { isExternalOcrConfigured, runExternalOcr } from "./ocr";

export class ImportError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 422) {
    super(message);
    this.name = "ImportError";
    this.code = code;
    this.status = status;
  }
}

export type IngestProgressStage =
  "extracted" | "ocr" | "structuring" | "verifying" | "storing_assets";

export type IngestDeferredReason = "vision" | "inline_budget";

export interface IngestProgressSnapshot {
  stage: IngestProgressStage;
  timingsMs: Record<string, number>;
  pageCount: number;
  mode: IngestionMode;
  scannedPages: number;
  twoColumnPages: number;
  tableCount: number;
  ocrProvider?: string;
}

export class IngestDeferredError extends Error {
  readonly reason: IngestDeferredReason;
  readonly progress: IngestProgressSnapshot;

  constructor(reason: IngestDeferredReason, message: string, progress: IngestProgressSnapshot) {
    super(message);
    this.name = "IngestDeferredError";
    this.reason = reason;
    this.progress = progress;
  }
}

export interface IngestAssetInput {
  key: string;
  pageNumber: number;
  mimeType: "image/png";
  width: number;
  height: number;
}

export interface IngestOptions {
  /** Upload an extracted diagram and return its private storage path. */
  storeAsset?: (asset: IngestAssetInput, data: Uint8Array) => Promise<string>;
  /** Called after key stages so the parse job can persist progress and timings. */
  onProgress?: (progress: IngestProgressSnapshot) => Promise<void> | void;
  /** Hand scanned/handwritten PDFs to the background queue before OCR/vision. */
  deferVision?: boolean;
  /** Absolute timestamp (ms) after which inline Gemini work should hand off. */
  deadlineAt?: number;
}

export interface IngestedPdf {
  extraction: ExtractedPdf;
  document: ParsedDocument;
  provider: "gemini" | "heuristic";
  warnings: string[];
  timingsMs: Record<string, number>;
}

function nonWhitespaceLength(text: string): number {
  return text.replace(/\s/g, "").length;
}

function mergeOcrPages(
  pages: PdfPageText[],
  scannedPages: number[],
  ocrPages: PdfPageText[],
): { pages: PdfPageText[]; changed: boolean } {
  const scanned = new Set(scannedPages);
  const ocrByPage = new Map(ocrPages.map((page) => [page.pageNumber, page.text]));
  let changed = false;

  const merged = pages.map((page) => {
    if (!scanned.has(page.pageNumber)) return page;
    const ocrText = ocrByPage.get(page.pageNumber)?.trim() ?? "";
    if (nonWhitespaceLength(ocrText) < 30) return page;
    changed = true;
    return { ...page, text: ocrText };
  });

  return { pages: merged, changed };
}

export async function ingestPdf(
  data: ArrayBuffer,
  options: IngestOptions = {},
): Promise<IngestedPdf> {
  const timingsMs: Record<string, number> = {
    extractionMs: 0,
    ocrMs: 0,
    structuringMs: 0,
    verificationMs: 0,
    assetsMs: 0,
  };
  let extraction: ExtractedPdf | undefined;
  let tableCount = 0;
  let ocrProvider: string | undefined;

  const snapshot = (stage: IngestProgressStage): IngestProgressSnapshot => ({
    stage,
    timingsMs: { ...timingsMs },
    pageCount: extraction?.pageCount ?? 0,
    mode: extraction?.mode ?? "typed",
    scannedPages: extraction?.scannedPages.length ?? 0,
    twoColumnPages: extraction ? extraction.richPages.filter((page) => page.twoColumn).length : 0,
    tableCount,
    ocrProvider,
  });

  const report = async (stage: IngestProgressStage) => {
    await options.onProgress?.(snapshot(stage));
  };

  const extractionStartedAt = Date.now();
  try {
    extraction = await extractPdfPages(data);
  } catch (error) {
    console.error("PDF extraction failed:", error);
    throw new ImportError(
      "extract_failed",
      "Could not read this PDF. It may be corrupted, encrypted or use an unsupported format.",
    );
  } finally {
    timingsMs.extractionMs = Math.round(Date.now() - extractionStartedAt);
  }

  if (
    options.deferVision &&
    extraction.scannedPages.length > 0 &&
    (Boolean(process.env.GEMINI_API_KEY) || isExternalOcrConfigured())
  ) {
    throw new IngestDeferredError(
      "vision",
      "Scanned or handwritten pages will be read by the background OCR/vision worker.",
      snapshot("extracted"),
    );
  }

  await report("extracted");

  const extraWarnings: string[] = [];
  let pages = extraction.pages;

  if (extraction.scannedPages.length > 0 && isExternalOcrConfigured()) {
    await report("ocr");
    const ocrStartedAt = Date.now();
    try {
      const ocr = await runExternalOcr(data, extraction.pageCount);
      const merged = mergeOcrPages(extraction.pages, extraction.scannedPages, ocr.pages);
      if (merged.changed) {
        pages = merged.pages;
        ocrProvider = ocr.provider;
        extraWarnings.push(
          "OCRmyPDF + Tesseract produced a text layer for scanned pages. Check OCR output carefully.",
        );
      }
    } catch (error) {
      extraWarnings.push(
        `OCRmyPDF failed (${error instanceof Error ? error.message.slice(0, 120) : "unknown error"}); trying vision transcription instead.`,
      );
    } finally {
      timingsMs.ocrMs = Math.round(Date.now() - ocrStartedAt);
    }
  }

  const scannedSet = new Set(extraction.scannedPages);
  const visionNeeded = new Set(
    pages
      .filter((page) => scannedSet.has(page.pageNumber) && nonWhitespaceLength(page.text) < 40)
      .map((page) => page.pageNumber),
  );
  const visionPages = extraction.visionPages.filter((page) => visionNeeded.has(page.pageNumber));
  const missingVisionPages = [...visionNeeded].filter(
    (pageNumber) => !visionPages.some((page) => page.pageNumber === pageNumber),
  );

  if (visionNeeded.size > 0 && !process.env.GEMINI_API_KEY && !ocrProvider) {
    throw new ImportError(
      "vision_required",
      "This PDF looks scanned or handwritten. Configure GEMINI_API_KEY for vision transcription, or install OCRmyPDF/Tesseract and set OCRMYPDF_BIN.",
    );
  }

  if (missingVisionPages.length > 0 && !ocrProvider) {
    throw new ImportError(
      "vision_render_failed",
      `Could not render page ${missingVisionPages[0]} of this scanned PDF for reading. Try a clearer PDF or a typed version.`,
    );
  }

  if (extraction.scannedPages.length === 0 && !extraction.hasTextLayer) {
    throw new ImportError(
      "no_text_layer",
      "This PDF has no readable text layer. Upload a typed PDF, or a scanned/handwritten PDF with clear page images for vision transcription.",
    );
  }

  const heuristic = parsePdfText(pages);
  tableCount = heuristic.meta?.tableCount ?? 0;

  const diagrams = extraction.diagrams.map((diagram) => ({
    key: diagram.key,
    pageNumber: diagram.pageNumber,
    width: diagram.width,
    height: diagram.height,
    data: diagram.data,
  }));

  if (options.deadlineAt !== undefined && process.env.GEMINI_API_KEY) {
    try {
      ensureInlineBudget(options.deadlineAt);
    } catch (error) {
      if (error instanceof InlineBudgetExceededError) {
        throw new IngestDeferredError(
          "inline_budget",
          "The import exceeded the inline time budget before Gemini structuring.",
          snapshot("structuring"),
        );
      }
      throw error;
    }
  }

  await report("structuring");

  const structuringStartedAt = Date.now();
  let structured: Awaited<ReturnType<typeof structureWithGemini>>;
  try {
    structured = await structureWithGemini(
      pages,
      heuristic,
      {
        pageCount: extraction.pageCount,
        mode: extraction.mode,
        visionPages,
        diagrams,
      },
      {
        deadlineAt: options.deadlineAt,
        onStage: async (stage) => {
          if (stage === "verifying") await report("verifying");
        },
      },
    );
  } catch (error) {
    if (timingsMs.structuringMs === 0) {
      timingsMs.structuringMs = Math.round(Date.now() - structuringStartedAt);
    }
    if (error instanceof InlineBudgetExceededError) {
      throw new IngestDeferredError(
        "inline_budget",
        "Gemini exceeded the inline time budget. The import was handed to the background worker.",
        snapshot("structuring"),
      );
    }
    throw error;
  }

  timingsMs.structuringMs = structured.timingsMs.structuringMs;
  timingsMs.verificationMs = structured.timingsMs.verificationMs;

  if (structured.provider === "heuristic" && visionNeeded.size > 0) {
    if (structured.document.questions.length === 0) {
      throw new ImportError(
        "ocr_failed",
        "Could not read questions from the scanned or handwritten pages. Try a clearer scan or create the test manually.",
      );
    }

    extraWarnings.push(
      `${visionNeeded.size} scanned/handwritten page(s) could not be structured with Gemini. Check for missing questions.`,
    );
  }

  if (structured.document.questions.length === 0) {
    throw new ImportError(
      "no_questions",
      "No questions could be read from this PDF. The layout may use an unsupported numbering style. Try the manual editor or upload a cleaner PDF.",
    );
  }

  // Attach extracted diagrams to questions. Gemini maps keys via imageRefs; we
  // also fall back when a page has exactly one question and one unclaimed figure.
  const diagramsByKey = new Map(extraction.diagrams.map((diagram) => [diagram.key, diagram]));
  const assignedKeys = new Map<number, string>();

  structured.document.questions.forEach((question, index) => {
    if (!question.imageUrl?.startsWith("asset:")) return;
    const key = question.imageUrl.slice("asset:".length);
    if (!diagramsByKey.has(key)) {
      extraWarnings.push(
        `Question ${question.number}: the matched diagram was not found in the extracted assets.`,
      );
      return;
    }
    assignedKeys.set(index, key);
  });

  const referencedKeys = new Set(assignedKeys.values());
  const unclaimed = extraction.diagrams.filter((diagram) => !referencedKeys.has(diagram.key));

  for (const diagram of unclaimed) {
    const candidates = structured.document.questions
      .map((question, index) => ({ question, index }))
      .filter(
        ({ question, index }) =>
          question.sourcePage === diagram.pageNumber && !assignedKeys.has(index),
      );
    if (candidates.length === 1) {
      assignedKeys.set(candidates[0]!.index, diagram.key);
    }
  }

  if (extraction.diagrams.length > 0) {
    await report("storing_assets");
  }

  const storedAssets = new Map<string, string>();
  let assetCount = 0;
  let missingStorageWarned = false;

  const storeDiagram = async (diagram: ExtractedDiagram): Promise<string | undefined> => {
    const cached = storedAssets.get(diagram.key);
    if (cached) return cached;
    if (!options.storeAsset) {
      if (!missingStorageWarned) {
        extraWarnings.push(
          "Diagram assets were extracted but asset storage is not configured; the figures could not be attached.",
        );
        missingStorageWarned = true;
      }
      return undefined;
    }
    const path = await options.storeAsset(
      {
        key: diagram.key,
        pageNumber: diagram.pageNumber,
        mimeType: diagram.mimeType,
        width: diagram.width,
        height: diagram.height,
      },
      diagram.data,
    );
    storedAssets.set(diagram.key, path);
    assetCount += 1;
    return path;
  };

  const assetsStartedAt = Date.now();
  const questions = [];
  try {
    for (let index = 0; index < structured.document.questions.length; index += 1) {
      const question = structured.document.questions[index]!;
      const key = assignedKeys.get(index);
      const diagram = key ? diagramsByKey.get(key) : undefined;
      const imageUrl = diagram ? await storeDiagram(diagram) : undefined;
      questions.push({ ...question, imageUrl });
    }

    const attachedKeys = new Set(assignedKeys.values());
    const unattached = extraction.diagrams.filter((diagram) => !attachedKeys.has(diagram.key));
    if (unattached.length > 0) {
      extraWarnings.push(
        `${unattached.length} extracted diagram(s) could not be matched to a question automatically. Check the paper and attach them manually if needed.`,
      );
    }
  } finally {
    timingsMs.assetsMs = Math.round(Date.now() - assetsStartedAt);
  }

  const twoColumnPages = extraction.richPages.filter((page) => page.twoColumn).length;
  const mergedWarnings = Array.from(
    new Set([...structured.document.warnings, ...extraction.warnings, ...extraWarnings]),
  );
  const document: ParsedDocument = {
    ...structured.document,
    questions,
    warnings: mergedWarnings,
    meta: {
      ...structured.document.meta,
      mode: structured.document.meta?.mode ?? extraction.mode,
      ocrProvider: ocrProvider ?? structured.document.meta?.ocrProvider,
      twoColumnPages,
      tableCount: structured.document.meta?.tableCount ?? heuristic.meta?.tableCount ?? 0,
      assetCount,
    },
  };

  return {
    extraction: {
      ...extraction,
      pages,
      hasTextLayer: pages.some((page) => nonWhitespaceLength(page.text) >= 40),
    },
    document,
    provider: structured.provider,
    warnings: mergedWarnings,
    timingsMs: { ...timingsMs },
  };
}
