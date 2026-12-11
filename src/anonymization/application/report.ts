import type { Entity } from "../../detection/index.ts";
import type { Replacement } from "../../pseudonymization/index.ts";
import { toJson } from "./json.ts";

const SCHEMA_VERSION = 1;

/** The JSON report. Never includes an original value (ADR 0010). */
export function renderReport(
  entities: readonly Entity[],
  replacementFor: (entity: Entity) => Replacement,
  pagesWithoutText: readonly number[],
): string {
  return toJson({
    entities: entities.map((entity) => ({
      type: entity.type,
      ...entity.span,
      source: entity.source,
      validated: entity.validated,
      ...replacementFor(entity),
    })),
    pagesWithoutText,
    schemaVersion: SCHEMA_VERSION,
  });
}
