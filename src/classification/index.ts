// Public API of the classification context (ADR 0017, 0019): what the orchestrator may import.
export { type ClassifiableDocument, type Classification, classify } from "./domain/classify.ts";
export { type DocumentClass, FINGERPRINTS_VERSION } from "./domain/fingerprints.ts";
