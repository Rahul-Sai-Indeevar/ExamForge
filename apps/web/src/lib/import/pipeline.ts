import "server-only";

import { parsePdfText, type ParsedDocument } from "@examforge/core";
import { extractPdfPages, type ExtractedPdf } from "./extract";
import { structureWithGemini } from "./gemini";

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

export interface IngestedPdf {
  extraction: ExtractedPdf;
  document: ParsedDocument;
  provider: "gemini" | "heuristic";
  warnings: string[];
}

export async function ingestPdf(data: ArrayBuffer): Promise<IngestedPdf> {
  let extraction: ExtractedPdf;

  try {
    extraction = await extractPdfPages(data);
  } catch (error) {
    console.error("PDF extraction failed:", error);
    throw new ImportError(
      "extract_failed",
      "Could not read this PDF. It may be corrupted, encrypted or use an unsupported format.",
    );
  }

  if (!extraction.hasTextLayer) {
    throw new ImportError(
      "no_text_layer",
      "This PDF has no readable text layer. Scanned and handwritten papers are not supported yet; upload a typed PDF or create the test manually.",
    );
  }

  const heuristic = parsePdfText(extraction.pages);

  if (heuristic.questions.length === 0) {
    throw new ImportError(
      "no_questions",
      "No numbered questions were detected. The layout may use an unsupported numbering style. Try the manual editor or a cleaner PDF.",
    );
  }

  const structured = await structureWithGemini(extraction.pages, heuristic);

  if (structured.document.questions.length === 0) {
    throw new ImportError(
      "no_questions",
      "The parser could not build any questions. Try the manual editor or upload a clearer PDF.",
    );
  }

  return {
    extraction,
    document: {
      ...structured.document,
      warnings: structured.warnings,
    },
    provider: structured.provider,
    warnings: structured.warnings,
  };
}
