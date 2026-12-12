import type { Document } from "../../extraction/index.ts";
import { detect } from "../domain/detect.ts";
import type { Entity } from "../domain/entity.ts";
import { chunkText, decodeEntities, readableCase } from "../domain/ner/ner.ts";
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
          // The model sees capitals as names; offsets do not move, so the entity keeps the original.
          const readable = readableCase(chunk.text);
          const tokens = await classifier.classify(readable);
          for (const entity of decodeEntities(readable, tokens, page.number)) {
            const start = entity.span.start + chunk.offset;
            const end = entity.span.end + chunk.offset;
            found.push({
              ...entity,
              span: { page: page.number, start, end },
              text: page.text.slice(start, end),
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
