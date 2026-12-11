import type { Entity } from "../../detection/index.ts";

/**
 * Replaces entities in the text of their page. They must be sorted and must not overlap, as
 * `detect` returns them. Everything else stays as it was.
 */
export function replaceEntities(
  text: string,
  entities: readonly Entity[],
  replacement: (entity: Entity) => string,
): string {
  let result = "";
  let position = 0;
  for (const entity of entities) {
    result += text.slice(position, entity.span.start) + replacement(entity);
    position = entity.span.end;
  }
  return result + text.slice(position);
}
