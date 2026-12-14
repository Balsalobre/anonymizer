import { describe, expect, test } from "bun:test";
import { makePdf, put } from "../../../../test/support/pdf.ts";
import type { TextRecognizer } from "../../application/ports.ts";
import type { Grey } from "../../domain/ocr/image.ts";
import type { OcrLine } from "../../domain/ocr/ocr-line.ts";
import { PDFIUM_VERSION, pdfExtractor } from "../pdf/pdfium-extractor.ts";
import { tesseractRecognizer } from "./tesseract-recognizer.ts";

/** Stands for Tesseract: its LSTM engine reads the words in the upright image, and nothing else. */
function fakeRecognizer(lines: readonly OcrLine[]): TextRecognizer & { readonly seen: Grey[] } {
  const seen: Grey[] = [];
  return {
    seen,
    version: "fake-ocr 1.0",
    recognize: async (images, engine) => {
      if (engine === "legacy") return images.map(() => []);
      seen.push(...images);
      return images.map((_, index) => (index === 0 ? lines : []));
    },
  };
}

const NIF_LINE: OcrLine = {
  box: { left: 300, top: 600, right: 900, bottom: 640 },
  words: [
    {
      text: "NIF",
      confidence: 96,
      box: { left: 300, top: 600, right: 390, bottom: 640 },
      symbols: [],
    },
    {
      text: "99995627E",
      confidence: 90,
      box: { left: 600, top: 600, right: 900, bottom: 640 },
      symbols: [],
    },
  ],
};

describe("pdfExtractor with OCR", () => {
  test("OCR-02 only the pages without text are read by OCR", async () => {
    const bytes = await makePdf((doc) => {
      put(doc, "Página con texto", 60, 100);
      doc.addPage();
      doc.rect(50, 50, 200, 200).stroke();
    });
    const recognizer = fakeRecognizer([NIF_LINE]);
    const extraction = await pdfExtractor(recognizer).extract({ name: "a.pdf", bytes });
    if (!extraction.ok) throw new Error(extraction.error);
    expect(extraction.value.document.pages.map(({ text }) => text)).toEqual([
      "Página con texto",
      "NIF   99995627E",
    ]);
    expect(extraction.value.pagesReadByOcr).toEqual([2]);
    expect(extraction.value.pagesWithoutText).toEqual([]);
    expect(extraction.value.extractor).toBe(`pdfium ${PDFIUM_VERSION}; fake-ocr 1.0, ocr rules 1`);
    // One page, read upright and turned both ways, at 300 dpi.
    expect(recognizer.seen.map(({ width, height }) => [width, height])).toEqual([
      [2550, 3300],
      [3300, 2550],
      [3300, 2550],
    ]);
  });

  test("OCR-02 a PDF with text everywhere is not read by OCR, and its extractor says so", async () => {
    const bytes = await makePdf((doc) => put(doc, "NIF 12345678Z", 60, 100));
    const recognizer = fakeRecognizer([NIF_LINE]);
    const extraction = await pdfExtractor(recognizer).extract({ name: "a.pdf", bytes });
    expect(extraction).toMatchObject({
      ok: true,
      value: { extractor: `pdfium ${PDFIUM_VERSION}`, pagesReadByOcr: [], unreadableWords: 0 },
    });
    expect(recognizer.seen).toEqual([]);
  });

  test("OCR-08 EXT-09 nothing to read, not even with OCR", async () => {
    const bytes = await makePdf((doc) => {
      doc.rect(50, 50, 200, 200).stroke();
    });
    expect(await pdfExtractor(fakeRecognizer([])).extract({ name: "a.pdf", bytes })).toEqual({
      ok: false,
      error: "no text in this PDF, not even with OCR",
    });
  });

  test("OCR-08 Tesseract finds no word in a drawing or a blank page", async () => {
    const bytes = await makePdf((doc) => {
      doc.rect(50, 50, 200, 200).stroke();
      doc.addPage();
    });
    expect(await pdfExtractor(tesseractRecognizer()).extract({ name: "a.pdf", bytes })).toEqual({
      ok: false,
      error: "no text in this PDF, not even with OCR",
    });
  }, 60_000);
});
