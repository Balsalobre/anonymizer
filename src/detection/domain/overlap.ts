import { ENTITY_TYPES, type EntityType } from "../../shared/entity-type.ts";
import type { Entity } from "./entity.ts";
import { normalize } from "./normalize.ts";

/**
 * Keeps one entity wherever several overlap and sorts the result. A rule beats a model; then the
 * longest wins, so that a short match never leaves the rest of a longer value in sight; then the
 * validated one; then the first type in glossary order. What a loser has outside every winner is
 * kept as a remnant (spec DET-63), so it is hidden too.
 */
export function resolveOverlaps(entities: readonly Entity[]): Entity[] {
  const kept: Entity[] = [];
  for (const entity of [...entities].sort(byPriority)) {
    const winners = kept.filter((other) => overlap(entity, other));
    if (winners.length === 0) kept.push(entity);
    else if (LEAVES_REMNANTS.has(entity.type)) kept.push(...remnants(entity, winners));
  }
  return kept.sort(byPosition);
}

/** Free text, where every piece says who: a piece of a NIF or an account is only loose digits. */
const LEAVES_REMNANTS: ReadonlySet<EntityType> = new Set(["PERSON", "ORGANIZATION", "ADDRESS"]);

const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

/** The parts of a loser that no winner covers, without spaces or punctuation at either end. */
function remnants(loser: Entity, winners: readonly Entity[]): Entity[] {
  const { page, start, end } = loser.span;
  const covered = winners.map(({ span }) => span).sort((a, b) => a.start - b.start);
  const gaps: { start: number; end: number }[] = [];
  let from = start;
  for (const span of covered) {
    if (span.start > from) gaps.push({ start: from, end: Math.min(span.start, end) });
    from = Math.max(from, span.end);
  }
  if (from < end) gaps.push({ start: from, end });

  return gaps.flatMap((gap) => {
    const raw = loser.text.slice(gap.start - start, gap.end - start);
    const text = raw.replace(EDGES, "");
    if (text === "") return [];
    const offset = gap.start + raw.indexOf(text);
    const remnant = { type: loser.type, text, validated: false };
    return [
      {
        ...remnant,
        span: { page, start: offset, end: offset + text.length },
        normalized: normalize(remnant),
        source: loser.source,
      },
    ];
  });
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
