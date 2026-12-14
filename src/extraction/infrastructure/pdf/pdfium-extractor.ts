// Reads PDFs with PDFium compiled to WebAssembly (ADR 0013). PDFium gives one box per character;
// turning boxes into lines is the domain's job (extraction/domain/layout).
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { init } from "@embedpdf/pdfium";
import { err, ok, type Result } from "../../../shared/result.ts";
import type { Extraction, TextExtractor, TextRecognizer } from "../../application/ports.ts";
import { OCR_RULES_VERSION, readScannedPage } from "../../application/read-scanned-page.ts";
import { type Glyph, layOut } from "../../domain/layout/lines.ts";
import { pageOf } from "../../domain/layout/page.ts";
import type { Grey } from "../../domain/ocr/image.ts";

/** The version of the package: it can change an output, so the manifest records it. */
export const PDFIUM_VERSION = "2.15.1";

const NOT_A_PDF = "not a valid PDF";
const PROTECTED = "the PDF is password-protected; save a copy without a password";
const FIELDS = "the PDF has fillable fields; print it to a new PDF first";
const NO_TEXT = "no text in this PDF; scanned documents are not supported yet";
const NO_TEXT_WITH_OCR = "no text in this PDF, not even with OCR";
/** Pages without text are drawn at this resolution for OCR (spec OCR). */
const OCR_DPI = 300;

/** FPDF_GetLastError: wrong or missing password. */
const ERROR_PASSWORD = 4;
/** FPDF_ANNOT_WIDGET: a field of a form. */
const WIDGET = 20;
/** Of a page's characters that PDFium cannot identify, more than this makes it unreadable. */
const UNREADABLE_SHARE = 0.05;
const UNKNOWN = "�";

type Pdfium = Awaited<ReturnType<typeof init>>;

let started: Promise<Pdfium> | undefined;

/** Starts PDFium the first time a PDF is read, and only then. */
function pdfium(): Promise<Pdfium> {
  started ??= (async () => {
    const wasm = createRequire(import.meta.url).resolve("@embedpdf/pdfium/pdfium.wasm");
    const lib = await init({ wasmBinary: new Uint8Array(await readFile(wasm)).buffer });
    lib.PDFiumExt_Init();
    return lib;
  })();
  return started;
}

/** Reads PDFs; with a recognizer, pages with no text of their own are read by OCR. */
export function pdfExtractor(recognizer?: TextRecognizer): TextExtractor {
  return {
    async extract({ bytes }) {
      if (bytes.length === 0) return err(NOT_A_PDF);
      return read(await pdfium(), bytes, recognizer);
    },
  };
}

/** Without OCR: tools and tests that only read text. */
export const pdfiumExtractor: TextExtractor = pdfExtractor();

/** Whether too many characters of a page could not be identified (EXT-12). */
export function isUnreadable(characters: readonly string[]): boolean {
  if (characters.length === 0) return false;
  const unknown = characters.filter((character) => character === UNKNOWN).length;
  return unknown / characters.length > UNREADABLE_SHARE;
}

async function read(
  lib: Pdfium,
  bytes: Uint8Array,
  recognizer: TextRecognizer | undefined,
): Promise<Result<Extraction, string>> {
  const { malloc, free } = lib.pdfium.wasmExports;
  const memory = malloc(bytes.length);
  heap(lib).set(bytes, memory);
  const document = lib.FPDF_LoadMemDocument(memory, bytes.length, "");
  try {
    if (!document) return err(lib.FPDF_GetLastError() === ERROR_PASSWORD ? PROTECTED : NOT_A_PDF);
    return await readPages(lib, document, recognizer);
  } finally {
    if (document) lib.FPDF_CloseDocument(document);
    free(memory);
  }
}

async function readPages(
  lib: Pdfium,
  document: number,
  recognizer: TextRecognizer | undefined,
): Promise<Result<Extraction, string>> {
  const count = lib.FPDF_GetPageCount(document);
  // Before anything else: a form field is not part of the text, and leaving it out silently
  // would give a result that looks complete.
  for (let index = 0; index < count; index++) {
    if (withPage(lib, document, index, (page) => hasFilledField(lib, page))) return err(FIELDS);
  }
  const pages = [];
  const pagesReadByOcr: number[] = [];
  let unreadableWords = 0;
  for (let index = 0; index < count; index++) {
    let glyphs = withPage(lib, document, index, (page) => glyphsOf(lib, page));
    const number = index + 1;
    if (isUnreadable(glyphs.map(({ text }) => text))) {
      return err(`the text of page ${number} cannot be read`);
    }
    if (recognizer && glyphs.length === 0) {
      const image = withPage(lib, document, index, (page) => drawn(lib, page, OCR_DPI));
      const read = await readScannedPage(recognizer, image, OCR_DPI);
      if (read.readableWords > 0) {
        glyphs = [...read.glyphs];
        pagesReadByOcr.push(number);
        unreadableWords += read.unreadableWords;
      }
    }
    pages.push(pageOf(number, layOut(glyphs)));
  }
  const pagesWithoutText = pages
    .filter(({ text }) => text.trim() === "")
    .map(({ number }) => number);
  if (pagesWithoutText.length === pages.length) return err(recognizer ? NO_TEXT_WITH_OCR : NO_TEXT);
  const ocr =
    recognizer && pagesReadByOcr.length > 0
      ? `; ${recognizer.version}, ocr rules ${OCR_RULES_VERSION}`
      : "";
  return ok({
    document: { pages },
    extractor: `pdfium ${PDFIUM_VERSION}${ocr}`,
    pagesWithoutText,
    pagesReadByOcr,
    unreadableWords,
  });
}

/** The page drawn in grey at `dpi`, for OCR. */
function drawn(lib: Pdfium, page: number, dpi: number): Grey {
  const width = Math.round((lib.FPDF_GetPageWidthF(page) / 72) * dpi);
  const height = Math.round((lib.FPDF_GetPageHeightF(page) / 72) * dpi);
  const bitmap = lib.FPDFBitmap_Create(width, height, 0);
  try {
    lib.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
    lib.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0);
    const buffer = lib.FPDFBitmap_GetBuffer(bitmap);
    const stride = lib.FPDFBitmap_GetStride(bitmap);
    const bgrx = heap(lib).subarray(buffer, buffer + stride * height);
    const pixels = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const at = y * stride + x * 4;
        // Integer weights (ITU-R 601), so the grey is the same on every machine.
        const [blue = 255, green = 255, red = 255] = bgrx.subarray(at, at + 3);
        pixels[y * width + x] = (29 * blue + 150 * green + 77 * red) >> 8;
      }
    }
    return { width, height, pixels };
  } finally {
    lib.FPDFBitmap_Destroy(bitmap);
  }
}

function withPage<T>(lib: Pdfium, document: number, index: number, use: (page: number) => T): T {
  const page = lib.FPDF_LoadPage(document, index);
  try {
    return use(page);
  } finally {
    lib.FPDF_ClosePage(page);
  }
}

/** A field is filled if it has a value other than an unchecked box. */
function hasFilledField(lib: Pdfium, page: number): boolean {
  const { malloc, free } = lib.pdfium.wasmExports;
  const size = 1024;
  const buffer = malloc(size);
  try {
    for (let index = 0; index < lib.FPDFPage_GetAnnotCount(page); index++) {
      const annotation = lib.FPDFPage_GetAnnot(page, index);
      try {
        if (lib.FPDFAnnot_GetSubtype(annotation) !== WIDGET) continue;
        const length = lib.FPDFAnnot_GetStringValue(annotation, "V", buffer, size);
        // UTF-16, with a terminator of two bytes. A longer value does not fit, and is a value.
        if (length > size) return true;
        const value = new TextDecoder("utf-16le").decode(
          heap(lib).slice(buffer, buffer + Math.max(0, length - 2)),
        );
        if (value.trim() !== "" && value !== "Off") return true;
      } finally {
        lib.FPDFPage_CloseAnnot(annotation);
      }
    }
    return false;
  } finally {
    free(buffer);
  }
}

function glyphsOf(lib: Pdfium, page: number): Glyph[] {
  const { malloc, free } = lib.pdfium.wasmExports;
  const text = lib.FPDFText_LoadPage(page);
  const box = malloc(16);
  try {
    const glyphs: Glyph[] = [];
    for (let index = 0; index < lib.FPDFText_CountChars(text); index++) {
      // Line breaks that PDFium adds on its own are not in the page.
      if (lib.FPDFText_IsGenerated(text, index) === 1) continue;
      lib.FPDFText_GetLooseCharBox(text, index, box);
      // FS_RECTF: left, top, right, bottom, as 32-bit floats.
      const view = new DataView(heap(lib).buffer, box, 16);
      glyphs.push({
        text: characterOf(lib.FPDFText_GetUnicode(text, index)),
        left: view.getFloat32(0, true),
        top: view.getFloat32(4, true),
        right: view.getFloat32(8, true),
        bottom: view.getFloat32(12, true),
        quarterTurns: quarterTurnsOf(lib.FPDFText_GetCharAngle(text, index)),
      });
    }
    return glyphs;
  } finally {
    free(box);
    lib.FPDFText_ClosePage(text);
  }
}

/** A code PDFium could not map to a character, or one that is not a character. */
function characterOf(code: number): string {
  const isCharacter =
    code > 0 &&
    code <= 0x10ffff &&
    !(code >= 0xd800 && code <= 0xdfff) &&
    (code & 0xfffe) !== 0xfffe;
  return isCharacter ? String.fromCodePoint(code) : UNKNOWN;
}

/** PDFium measures the angle clockwise; the domain counts counterclockwise turns. */
function quarterTurnsOf(radians: number): Glyph["quarterTurns"] {
  const turns = -Math.round(radians / (Math.PI / 2));
  return (((turns % 4) + 4) % 4) as Glyph["quarterTurns"];
}

/** The memory of the module. It can be replaced when it grows, so it is never kept. */
function heap(lib: Pdfium): Uint8Array {
  return (lib.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;
}
