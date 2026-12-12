// Public API of the anonymization context (ADR 0015, 0017): its use cases, for the composition root.
export {
  anonymizeDocuments,
  type Dependencies,
  type DocumentResult,
  type RunFailure,
} from "./application/anonymize-documents.ts";
export {
  type AnonymizeFolderDependencies,
  type AnonymizeFolderRequest,
  anonymizeFolder,
  type FolderRun,
} from "./application/anonymize-folder.ts";
export { type CreateKeyDependencies, createKey } from "./application/create-key.ts";
export type { RunOptions } from "./application/manifest.ts";
export type { Input, InputFolder, OutputFile, OutputWriter } from "./application/ports.ts";
export { type Preview, type PreviewEntity, previewDocument } from "./application/preview.ts";
export { loadRunOptions, type RunSettings } from "./application/run-options.ts";
export {
  type ServeScreenDependencies,
  type ServeScreenRequest,
  serveScreen,
} from "./application/serve-screen.ts";
export type { WebServer } from "./application/web-server.ts";
