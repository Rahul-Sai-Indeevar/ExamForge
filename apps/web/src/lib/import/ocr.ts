import "server-only";

import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import type { PdfPageText } from "@examforge/core";

const execFileAsync = promisify(execFile);

export interface ExternalOcrResult {
  provider: string;
  pages: PdfPageText[];
}

export function isExternalOcrConfigured(): boolean {
  return Boolean(process.env.OCRMYPDF_BIN?.trim());
}

/**
 * Optional self-hosted OCR path using OCRmyPDF + Tesseract.
 *
 * Vercel's serverless runtime does not include the OCRmyPDF/Tesseract binaries,
 * so hosted deployments fall back to Gemini vision. Self-hosters or worker
 * deployments can set OCRMYPDF_BIN to run local OCR before vision and provide an
 * offline-capable path (OCRmyPDF invokes Tesseract for each rendered page).
 */
export async function runExternalOcr(
  data: ArrayBuffer,
  pageCount: number,
): Promise<ExternalOcrResult> {
  const binary = process.env.OCRMYPDF_BIN?.trim();
  if (!binary) throw new Error("OCRMYPDF_BIN is not configured.");

  const language = process.env.OCR_LANGUAGES?.trim() || "eng";
  const directory = await mkdtemp(join(tmpdir(), "examforge-ocr-"));
  const inputPath = join(directory, "input.pdf");
  const outputPath = join(directory, "output.pdf");
  const sidecarPath = join(directory, "output.txt");

  try {
    await writeFile(inputPath, Buffer.from(data));
    await execFileAsync(
      binary,
      [
        "--skip-text",
        "--sidecar",
        sidecarPath,
        "--output-type",
        "pdf",
        "-l",
        language,
        inputPath,
        outputPath,
      ],
      { timeout: 180_000, maxBuffer: 8 * 1024 * 1024 },
    );

    const sidecar = await readFile(sidecarPath, "utf8");
    const chunks = sidecar.split("\f");
    const pages: PdfPageText[] = Array.from({ length: pageCount }, (_, index) => ({
      pageNumber: index + 1,
      text: (chunks[index] ?? "").trim(),
    }));

    return { provider: "ocrmypdf+tesseract", pages };
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}
