import { detect } from "../domain/detect.ts";
import type { Entity } from "../domain/entity.ts";
import { chunkText, decodeEntities, readableCase, screenModelEntities } from "../domain/ner/ner.ts";
import { normalize } from "../domain/normalize.ts";
import { resolveOverlaps } from "../domain/overlap.ts";
import { repeatValues } from "../domain/repeat.ts";
import type { PagedText } from "../domain/text.ts";
import type { EntityDetector, TokenClassifier } from "./ports.ts";

/** Rules only. */
export const ruleDetector: EntityDetector = { detect: async (document) => detect(document) };

/** Names and organizations found by a model. */
export function nerDetector(classifier: TokenClassifier): EntityDetector {
  return {
    detect: async (document: PagedText) => {
      const found: Entity[] = [];
      for (const page of document.pages) {
        const onPage: Entity[] = [];
        for (const chunk of chunkText(page.text)) {
          // The model sees capitals as names; offsets do not move, so the entity keeps the original.
          const readable = readableCase(chunk.text);
          const tokens = await classifier.classify(readable);
          for (const entity of decodeEntities(readable, tokens, page.number)) {
            const start = entity.span.start + chunk.offset;
            const end = entity.span.end + chunk.offset;
            onPage.push({
              ...entity,
              span: { page: page.number, start, end },
              text: page.text.slice(start, end),
              normalized: normalize({ ...entity, text: page.text.slice(start, end) }),
            });
          }
        }
        found.push(...screenModelEntities(page, onPage));
      }
      return found;
    },
  };
}

/**
 * Runs every detector and keeps one entity wherever they overlap (ADR 0005). Then a value found
 * once is looked for everywhere else, and overlaps are resolved again (ADR 0020).
 */
export function layeredDetector(...detectors: readonly EntityDetector[]): EntityDetector {
  return {
    detect: async (document) => {
      const found = resolveOverlaps(
        (await Promise.all(detectors.map((d) => d.detect(document)))).flat(),
      );
      return resolveOverlaps([...found, ...repeatValues(document, found)]);
    },
  };
}
