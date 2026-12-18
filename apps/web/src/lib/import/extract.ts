import "server-only";

import {
  extractImages,
  extractTextItems,
  getDocumentProxy,
  inspectPages,
  renderPageAsImage,
} from "unpdf";
import { reflowPageText, type LayoutTextItem, type PdfPageText } from "@examforge/core";

export type IngestionMode = "typed" | "scanned" | "mixed";

export interface ExtractedBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedDiagram {
  /** Stable key used to map the diagram to a structured question. */
  key: string;
  pageNumber: number;
  imageIndex: number;
  data: Uint8Array;
  mimeType: "image/png";
  width: number;
  height: number;
  bounds: ExtractedBounds;
  coverage: number;
}

export interface ExtractedVisionPage {
  pageNumber: number;
  data: Uint8Array;
  mimeType: "image/jpeg" | "image/png";
  width: number;
  height: number;
}

export interface ExtractedRichPage {
  pageNumber: number;
  text: string;
  width: number;
  height: number;
  textLength: number;
  invisibleTextLength: number;
  extractedChars: number;
  imageCount: number;
  imageCoverage: number;
  twoColumn: boolean;
  needsVision: boolean;
}

export interface ExtractedPdf {
  pages: PdfPageText[];
  richPages: ExtractedRichPage[];
  pageCount: number;
  charCount: number;
  hasTextLayer: boolean;
  mode: IngestionMode;
  scannedPages: number[];
  visionPages: ExtractedVisionPage[];
  diagrams: ExtractedDiagram[];
  warnings: string[];
}

const MIN_VISION_TEXT = 40;
const MAX_DIAGRAMS_PER_PAGE = 8;
const MAX_DIAGRAMS_TOTAL = 40;
const MAX_VISION_DIMENSION = 1700;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function nonWhitespaceLength(text: string): number {
  return text.replace(/\s/g, "").length;
}

async function toVisionImage(
  data: Uint8Array,
  mimeType: "image/png" | "image/jpeg",
): Promise<{
  data: Uint8Array;
  mimeType: "image/png" | "image/jpeg";
  width: number;
  height: number;
}> {
  try {
    const { createCanvas, loadImage } = await import("@napi-rs/canvas");
    const image = await loadImage(Buffer.from(data));
    const longest = Math.max(image.width, image.height);
    const scale = Math.min(1, MAX_VISION_DIMENSION / Math.max(1, longest));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const jpeg = canvas.toBuffer("image/jpeg", 84);
    return { data: new Uint8Array(jpeg), mimeType: "image/jpeg", width, height };
  } catch {
    const { loadImage } = await import("@napi-rs/canvas");
    const image = await loadImage(Buffer.from(data));
    return {
      data,
      mimeType,
      width: Math.max(1, image.width),
      height: Math.max(1, image.height),
    };
  }
}

function isDiagramCandidate(image: { width: number; height: number; coverage: number }): boolean {
  return (
    image.width >= 64 && image.height >= 48 && image.coverage >= 0.004 && image.coverage <= 0.62
  );
}

/**
 * Extract the text layer, page-layout coordinates and embedded figures from a
 * PDF. Pages with almost no extractable text and a large image are flagged for
 * vision/OCR. We keep the raw embedded figure bytes and bounds so diagrams can
 * be stored as private assets and shown in the Review Studio and attempts.
 */
export async function extractPdfPages(data: ArrayBuffer): Promise<ExtractedPdf> {
  // PDF.js transfers the input buffer to its worker. Pass a copy so callers can
  // safely retry OCR/vision or reuse the upload buffer.
  const pdfBytes = new Uint8Array(data.slice(0));
  const pdf = await getDocumentProxy(pdfBytes);
  const warnings: string[] = [];

  try {
    const inspection = await inspectPages(pdf);
    const totalPages = inspection.totalPages || pdf.numPages;
    const selection = Array.from({ length: totalPages }, (_, index) => index + 1);
    const textResult = await extractTextItems(pdf, { pages: selection });

    const pages: PdfPageText[] = [];
    const richPages: ExtractedRichPage[] = [];
    const scannedPages: number[] = [];
    const visionPages: ExtractedVisionPage[] = [];
    const diagrams: ExtractedDiagram[] = [];
    const seenDiagramKeys = new Set<string>();

    for (let index = 0; index < totalPages; index += 1) {
      const pageNumber = index + 1;
      const pageInfo = inspection.pages[index];
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const pageWidth = viewport.width || 595;
      const pageHeight = viewport.height || 842;

      const items = (textResult.items[index] ?? []).map<LayoutTextItem>((item) => ({
        text: item.str,
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        fontSize: item.fontSize,
        hasEOL: item.hasEOL,
      }));

      const layout = reflowPageText(items, pageWidth, pageHeight);
      const text = layout.text;
      const extractedChars = nonWhitespaceLength(text);
      const imageCount = pageInfo?.imageCount ?? 0;
      const imageCoverage = pageInfo?.imageCoverage ?? 0;
      const textLength = pageInfo?.textLength ?? extractedChars;
      const invisibleTextLength = pageInfo?.invisibleTextLength ?? 0;

      const needsVision =
        extractedChars < MIN_VISION_TEXT &&
        imageCount > 0 &&
        (imageCoverage >= 0.25 || textLength === 0);

      const pageText = layout.text;
      pages.push({ pageNumber, text: pageText });
      richPages.push({
        pageNumber,
        text: pageText,
        width: pageWidth,
        height: pageHeight,
        textLength,
        invisibleTextLength,
        extractedChars,
        imageCount,
        imageCoverage,
        twoColumn: layout.twoColumn,
        needsVision,
      });

      if (needsVision) scannedPages.push(pageNumber);

      let pageImages: Awaited<ReturnType<typeof extractImages>> = [];
      try {
        pageImages = await extractImages(pdf, pageNumber, { format: "png" });
      } catch (error) {
        warnings.push(
          `Page ${pageNumber}: embedded images could not be decoded (${error instanceof Error ? error.message : "unknown error"}).`,
        );
      }

      const pageArea = Math.max(1, pageWidth * pageHeight);
      const seenKeys = new Set<string>();
      let diagramsOnPage = 0;
      let bestVisionCandidate: {
        data: Uint8Array;
        coverage: number;
        width: number;
        height: number;
      } | null = null;

      for (let imageIndex = 0; imageIndex < pageImages.length; imageIndex += 1) {
        const image = pageImages[imageIndex]!;
        if (!image.data || image.data.length === 0) continue;
        if (image.key && seenKeys.has(image.key)) continue;
        if (image.key) seenKeys.add(image.key);

        const bounds: ExtractedBounds = {
          x: image.bounds.x,
          y: image.bounds.y,
          width: image.bounds.width,
          height: image.bounds.height,
        };
        const area = Math.max(0, bounds.width * bounds.height);
        const coverage = clamp01(area / pageArea);

        if (needsVision && coverage > (bestVisionCandidate?.coverage ?? 0)) {
          bestVisionCandidate = {
            data: image.data,
            coverage,
            width: image.width,
            height: image.height,
          };
        }

        if (
          !isDiagramCandidate({ width: image.width, height: image.height, coverage }) ||
          diagrams.length >= MAX_DIAGRAMS_TOTAL ||
          diagramsOnPage >= MAX_DIAGRAMS_PER_PAGE
        ) {
          continue;
        }

        const keyBase = `p${pageNumber}-i${imageIndex}`;
        const key = `${keyBase}-${image.width}x${image.height}`;
        if (seenDiagramKeys.has(key)) continue;
        seenDiagramKeys.add(key);

        diagrams.push({
          key,
          pageNumber,
          imageIndex,
          data: image.data,
          mimeType: "image/png",
          width: image.width,
          height: image.height,
          bounds,
          coverage,
        });
        diagramsOnPage += 1;
      }

      if (needsVision) {
        let visionCandidate: ExtractedVisionPage | null = null;

        if (bestVisionCandidate && bestVisionCandidate.coverage >= 0.35) {
          try {
            const normalised = await toVisionImage(bestVisionCandidate.data, "image/png");
            visionCandidate = {
              pageNumber,
              data: normalised.data,
              mimeType: normalised.mimeType,
              width: normalised.width,
              height: normalised.height,
            };
          } catch {
            visionCandidate = {
              pageNumber,
              data: bestVisionCandidate.data,
              mimeType: "image/png",
              width: bestVisionCandidate.width,
              height: bestVisionCandidate.height,
            };
          }
        }

        if (!visionCandidate) {
          try {
            const rendered = await renderPageAsImage(pdf, pageNumber, {
              scale: 1.35,
              format: "jpeg",
              quality: 82,
              canvasImport: () => import("@napi-rs/canvas"),
            });
            const bytes = rendered instanceof Uint8Array ? rendered : new Uint8Array();
            if (bytes.length > 0) {
              const normalised = await toVisionImage(bytes, "image/jpeg");
              visionCandidate = {
                pageNumber,
                data: normalised.data,
                mimeType: normalised.mimeType,
                width: normalised.width,
                height: normalised.height,
              };
            }
          } catch (error) {
            warnings.push(
              `Page ${pageNumber}: could not render the scan for vision (${error instanceof Error ? error.message : "unknown error"}).`,
            );
          }
        }

        if (visionCandidate) visionPages.push(visionCandidate);
      }
    }

    const charCount = pages.reduce((sum, page) => sum + nonWhitespaceLength(page.text), 0);
    const pagesWithText = countPagesWithText(pages, 40);
    const hasTextLayer = charCount >= 80 && pagesWithText > 0;
    const mode: IngestionMode =
      scannedPages.length === 0
        ? "typed"
        : scannedPages.length === totalPages
          ? "scanned"
          : "mixed";

    if (scannedPages.length > 0) {
      warnings.push(
        `${scannedPages.length} page(s) have little or no text layer and will be read with vision/OCR.`,
      );
    }

    return {
      pages,
      richPages,
      pageCount: totalPages,
      charCount,
      hasTextLayer,
      mode,
      scannedPages,
      visionPages,
      diagrams,
      warnings,
    };
  } finally {
    await pdf.cleanup().catch(() => undefined);
  }
}

function countPagesWithText(pages: PdfPageText[], minChars: number): number {
  return pages.filter((page) => nonWhitespaceLength(page.text) >= minChars).length;
}
