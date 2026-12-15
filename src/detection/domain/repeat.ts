import type { Entity } from "./entity.ts";
import type { PagedText } from "./text.ts";

/** Shorter values are not repeated: the same limit the verification uses (spec VER). */
const MIN_LENGTH = 3;

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A value found once is hidden wherever it is written (ADR 0020, DET-06): every other occurrence of
 * a detected value, written exactly the same way and as a whole word, becomes a repeated entity
 * with the same type, normalized value, source and validation. Overlaps are left to the caller.
 */
export function repeatValues(document: PagedText, entities: readonly Entity[]): Entity[] {
  const found = new Set(entities.map(({ span }) => `${span.page}:${span.start}:${span.end}`));
  const seen = new Set<string>();
  const repeated: Entity[] = [];
  for (const entity of entities) {
    const key = `${entity.type}\u0000${entity.text}`;
    if (entity.text.trim().length < MIN_LENGTH || seen.has(key)) continue;
    seen.add(key);
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegex(entity.text)}(?![\\p{L}\\p{N}])`,
      "gu",
    );
    for (const page of document.pages) {
      for (const match of page.text.matchAll(pattern)) {
        const span = { page: page.number, start: match.index, end: match.index + match[0].length };
        if (found.has(`${span.page}:${span.start}:${span.end}`)) continue;
        repeated.push({ ...entity, span });
      }
    }
  }
  return repeated;
}
