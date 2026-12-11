// Public API of the extraction context (ADR 0015): what the other contexts may import.
export { extractorByExtension } from "./application/extractor-by-extension.ts";
export type { Extraction, InputFile, TextExtractor } from "./application/ports.ts";
export { type Document, labelAbove, type Page, type PageCell } from "./domain/document.ts";
export type { Glyph } from "./domain/layout/lines.ts";
