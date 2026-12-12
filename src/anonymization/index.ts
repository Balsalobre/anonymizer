// Public API of the anonymization context (ADR 0015): what the other contexts may import.
export {
  anonymizeDocuments,
  type Dependencies,
  type DocumentResult,
  type RunFailure,
} from "./application/anonymize-documents.ts";
export type { RunOptions } from "./application/manifest.ts";
export type { OutputFile, OutputWriter } from "./application/ports.ts";
export { type Preview, type PreviewEntity, previewDocument } from "./application/preview.ts";
export type { WebServer } from "./application/web-server.ts";
