import type { Result } from "../../shared/result.ts";
import type { Document } from "../domain/document.ts";
import type { Grey } from "../domain/ocr/image.ts";
import type { OcrLine } from "../domain/ocr/ocr-line.ts";

export interface InputFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface Extraction {
  readonly document: Document;
  /** What read the text, with its version if it changes the output. Recorded in the manifest. */
  readonly extractor: string;
  /** Pages that came out empty, for the report. */
  readonly pagesWithoutText: readonly number[];
  /** Pages that had no text of their own and were read by OCR (spec OCR). */
  readonly pagesReadByOcr: readonly number[];
  /** Words OCR read with too little confidence, written as `<UNREADABLE>`. */
  readonly unreadableWords: number;
}

/** Turns a file into text. The error says why it could not, for people to read. */
export interface TextExtractor {
  extract(input: InputFile): Promise<Result<Extraction, string>>;
}

/**
 * Which of Tesseract's two engines reads: `lstm` reads most text best; `legacy` reads characters
 * that stand far apart, and is asked only about the words `lstm` doubts (spec OCR).
 */
export type OcrEngine = "lstm" | "legacy";

/** OCR: reads the words of images (ADR 0018). */
export interface TextRecognizer {
  /** The engine and its data, with their versions: they change an output (manifest). */
  readonly version: string;
  /** The lines of each image, in the same order. */
  recognize(images: readonly Grey[], engine: OcrEngine): Promise<readonly (readonly OcrLine[])[]>;
}
