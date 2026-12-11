// Public API of the detection context (ADR 0015): what the other contexts may import.
export { detect, RULE_SET_VERSION } from "./domain/detect.ts";
export { ENTITY_TYPES, type Entity, type EntityType, type Span } from "./domain/entity.ts";
export { normalize } from "./domain/normalize.ts";
