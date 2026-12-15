import type { Classification } from "../../classification/index.ts";
import type { Entity } from "../../detection/index.ts";
import type { Replacement } from "../../pseudonymization/index.ts";
import { toJson } from "./json.ts";

const SCHEMA_VERSION = 1;

/** How the pages were read (spec EXT, OCR). */
export interface PagesRead {
  readonly pagesWithoutText: readonly number[];
  readonly pagesReadByOcr: readonly number[];
  readonly unreadableWords: number;
}

/**
 * The JSON report. Never includes an original value (ADR 0010): the phrases of a classification
 * are those of spec CLS, not text of the document.
 */
export function renderReport(
  entities: readonly Entity[],
  replacementFor: (entity: Entity) => Replacement,
  { pagesWithoutText, pagesReadByOcr, unreadableWords }: PagesRead,
  classification: Classification,
): string {
  return toJson({
    classification,
    entities: entities.map((entity) => ({
      type: entity.type,
      ...entity.span,
      source: entity.source,
      validated: entity.validated,
      ...replacementFor(entity),
    })),
    pagesReadByOcr,
    pagesWithoutText,
    schemaVersion: SCHEMA_VERSION,
    unreadableWords,
  });
}
