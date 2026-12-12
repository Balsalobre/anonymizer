// Public API of the extraction context (ADR 0015, 0017): what the orchestrator may import.
export { extractorByExtension } from "./application/extractor-by-extension.ts";
export type { Extraction, InputFile, TextExtractor } from "./application/ports.ts";
export type { Document, Page, PageCell } from "./domain/document.ts";
export type { Glyph } from "./domain/layout/lines.ts";
