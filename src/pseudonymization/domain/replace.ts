import type { SensitiveValue } from "./sensitive-value.ts";

/**
 * Replaces entities in the text of their page. They must be sorted and must not overlap, as
 * detection returns them. Everything else stays as it was.
 */
export function replaceEntities<T extends SensitiveValue>(
  text: string,
  entities: readonly T[],
  replacement: (entity: T) => string,
): string {
  let result = "";
  let position = 0;
  for (const entity of entities) {
    result += text.slice(position, entity.span.start) + replacement(entity);
    position = entity.span.end;
  }
  return result + text.slice(position);
}
