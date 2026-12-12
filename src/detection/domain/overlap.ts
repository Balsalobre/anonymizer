import { ENTITY_TYPES } from "../../shared/entity-type.ts";
import type { Entity } from "./entity.ts";

/**
 * Keeps one entity wherever several overlap and sorts the result. A rule beats a model; then the
 * longest wins, so that a
 * short match never leaves the rest of a longer value in sight; then the validated one; then the
 * first type in glossary order.
 */
export function resolveOverlaps(entities: readonly Entity[]): Entity[] {
  const kept: Entity[] = [];
  for (const entity of [...entities].sort(byPriority)) {
    if (!kept.some((other) => overlap(entity, other))) kept.push(entity);
  }
  return kept.sort(byPosition);
}

const length = ({ span }: Entity): number => span.end - span.start;

const typeOrder = ({ type }: Entity): number => ENTITY_TYPES.indexOf(type);

function byPriority(a: Entity, b: Entity): number {
  return (
    Number(b.source === "rule") - Number(a.source === "rule") ||
    length(b) - length(a) ||
    Number(b.validated) - Number(a.validated) ||
    typeOrder(a) - typeOrder(b) ||
    byPosition(a, b)
  );
}

// Entities of one list no longer overlap, so page and start are enough to order them.
function byPosition(a: Entity, b: Entity): number {
  return a.span.page - b.span.page || a.span.start - b.span.start;
}

function overlap(a: Entity, b: Entity): boolean {
  return a.span.page === b.span.page && a.span.start < b.span.end && b.span.start < a.span.end;
}
