// Public API of the detection context (ADR 0015, 0017): what the orchestrator may import.
export { layeredDetector, nerDetector, ruleDetector } from "./application/detectors.ts";
export type { EntityDetector, TokenClassifier } from "./application/ports.ts";
export { detect, RULE_SET_VERSION } from "./domain/detect.ts";
export type { Entity, Span } from "./domain/entity.ts";
export type { LabeledToken } from "./domain/ner/ner.ts";
export type { PagedText, TextCell, TextPage } from "./domain/text.ts";
