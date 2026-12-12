// Public API of the detection context (ADR 0015): what the other contexts may import.
export { layeredDetector, nerDetector, ruleDetector } from "./application/detectors.ts";
export type { EntityDetector, TokenClassifier } from "./application/ports.ts";
export { detect, RULE_SET_VERSION } from "./domain/detect.ts";
export { ENTITY_TYPES, type Entity, type EntityType, type Span } from "./domain/entity.ts";
export type { LabeledToken } from "./domain/ner/ner.ts";
export { normalize } from "./domain/normalize.ts";
