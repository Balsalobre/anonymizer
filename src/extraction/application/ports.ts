import type { Result } from "../../shared/result.ts";
import type { Document } from "../domain/document.ts";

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
}

/** Turns a file into text. The error says why it could not, for people to read. */
export interface TextExtractor {
  extract(input: InputFile): Promise<Result<Extraction, string>>;
}
