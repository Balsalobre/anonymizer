import type { Document } from "../domain/document.ts";
import type { Result } from "../domain/result.ts";

/** The secret behind the tokens: 32 bytes (ADR 0004). */
export type Key = Uint8Array;

/** Hashes as lower-case hex. A port because the domain cannot import `node:crypto` (ADR 0007). */
export interface Hasher {
  hmacSha256(key: Key, text: string): string;
  sha256(bytes: Uint8Array): string;
}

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

export interface OutputFile {
  readonly name: string;
  readonly content: string;
}

export interface OutputWriter {
  write(file: OutputFile): Promise<void>;
}

/** Keys kept in files. A location is whatever the person typed. */
export interface KeyStore {
  read(location: string): Promise<Result<Key, "missing" | "malformed">>;
  /** Creates a random key. It never replaces one: losing a key breaks linkage for good. */
  create(location: string): Promise<Result<Key, "exists">>;
}
