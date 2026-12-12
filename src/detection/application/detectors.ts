import type { Document } from "../../extraction/index.ts";
import { detect } from "../domain/detect.ts";
import type { Entity } from "../domain/entity.ts";
import { chunkText, decodeEntities } from "../domain/ner/ner.ts";
import { resolveOverlaps } from "../domain/overlap.ts";
import type { EntityDetector, TokenClassifier } from "./ports.ts";

/** Rules only. */
export const ruleDetector: EntityDetector = { detect: async (document) => detect(document) };

/** Names and organizations found by a model. */
export function nerDetector(classifier: TokenClassifier): EntityDetector {
  return {
    detect: async (document: Document) => {
      const found: Entity[] = [];
      for (const page of document.pages) {
        for (const chunk of chunkText(page.text)) {
          const tokens = await classifier.classify(chunk.text);
          for (const entity of decodeEntities(chunk.text, tokens, page.number)) {
            found.push({
              ...entity,
              span: {
                page: page.number,
                start: entity.span.start + chunk.offset,
                end: entity.span.end + chunk.offset,
              },
            });
          }
        }
      }
      return found;
    },
  };
}

/** Runs every detector and keeps one entity wherever they overlap (ADR 0005). */
export function layeredDetector(...detectors: readonly EntityDetector[]): EntityDetector {
  return {
    detect: async (document) =>
      resolveOverlaps((await Promise.all(detectors.map((d) => d.detect(document)))).flat()),
  };
}
