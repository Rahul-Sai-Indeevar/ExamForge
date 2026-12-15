import "server-only";

import { extractText } from "unpdf";

export interface ExtractedPdf {
  pages: { pageNumber: number; text: string }[];
  pageCount: number;
  charCount: number;
  hasTextLayer: boolean;
}

/**
 * Extract the text layer page by page. Image-only (scanned) PDFs produce
 * almost no text, which the pipeline reports explicitly instead of guessing.
 */
export async function extractPdfPages(data: ArrayBuffer): Promise<ExtractedPdf> {
  const { totalPages, text } = await extractText(new Uint8Array(data), { mergePages: false });

  const pages = text.map((pageText, index) => ({
    pageNumber: index + 1,
    text: pageText ?? "",
  }));

  const charCount = pages.reduce((sum, page) => sum + page.text.replace(/\s/g, "").length, 0);
  const pagesWithText = pages.filter((page) => page.text.trim().length >= 40).length;
  const hasTextLayer = charCount >= 80 && pagesWithText > 0;

  return { pages, pageCount: totalPages, charCount, hasTextLayer };
}
