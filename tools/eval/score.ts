import type { Entity } from "../../src/detection/index.ts";
import { ENTITY_TYPES, type EntityType } from "../../src/shared/entity-type.ts";
import type { CorpusDocument, GoldSpan } from "./corpus.ts";

/**
 * What became of a piece of gold:
 * - `found`: something of its type overlaps it, and together they cover all of it;
 * - `partial`: something overlaps it but part of it stays written (a leak);
 * - `wrong-type`: all of it is covered, by other types or its own and others (hidden, wrongly named);
 *
 * Spaces and punctuation between two covers do not count as written.
 * - `missed`: nothing touches it (a leak).
 */
export type Outcome = "found" | "partial" | "wrong-type" | "missed";

export interface GoldResult {
  readonly document: string;
  readonly gold: GoldSpan;
  readonly text: string;
  readonly outcome: Outcome;
}

export interface Unexpected {
  readonly document: string;
  readonly type: EntityType;
  readonly text: string;
  readonly source: "rule" | "ner";
}

export interface TypeScore {
  readonly type: EntityType;
  readonly gold: number;
  readonly found: number;
  readonly partial: number;
  readonly wrongType: number;
  readonly missed: number;
  readonly predicted: number;
  readonly unexpected: number;
  /** Hidden completely, whatever the type it was given: what matters for privacy. */
  readonly hidden: number;
  /** `null` when there is no gold or nothing predicted to divide by. */
  readonly recall: number | null;
  readonly hiddenRate: number | null;
  readonly precision: number | null;
}

export interface Score {
  readonly byType: readonly TypeScore[];
  readonly total: Omit<TypeScore, "type">;
  readonly results: readonly GoldResult[];
  readonly unexpected: readonly Unexpected[];
}

interface Range {
  readonly start: number;
  readonly end: number;
}

const overlaps = (a: Range, b: Range): boolean => a.start < b.end && b.start < a.end;

/** A gap of spaces and punctuation only: left written, it says nothing (`Calle X 1, 28013 Y`). */
const BLANK = /^[^\p{L}\p{N}]*$/u;

/**
 * True if the union of `covers` leaves no letter or digit of `target` out: what lies between two
 * covers may stay written if it is only spaces and punctuation.
 */
function covered(text: string, target: Range, covers: readonly Range[]): boolean {
  let position = target.start;
  const sorted = covers.filter((c) => overlaps(c, target)).sort((a, b) => a.start - b.start);
  const blank = (from: number, to: number) => BLANK.test(text.slice(from, to));
  for (const cover of sorted) {
    if (cover.start > position && !blank(position, cover.start)) return false;
    position = Math.max(position, cover.end);
  }
  return position >= target.end || blank(position, target.end);
}

const ratio = (part: number, whole: number): number | null => (whole === 0 ? null : part / whole);

/**
 * Found when its own type covers it (for an address, `POSTCODE` counts as its own); hidden with a
 * wrong type when it takes other types too; partial when letters or digits stay written.
 */
function outcomeOf(text: string, gold: GoldSpan, predicted: readonly Entity[]): Outcome {
  const touching = predicted.filter(({ span }) => overlaps(span, gold));
  if (touching.length === 0) return "missed";
  const spans = (entities: readonly Entity[]) => entities.map(({ span }) => span);
  // A postcode inside an address is part of it: it has its own type so that it can be generalized
  // to its province, and that is not a miss (EVAL-06).
  const sameType = touching.filter(
    ({ type }) => type === gold.type || (gold.type === "ADDRESS" && type === "POSTCODE"),
  );
  if (sameType.length > 0 && covered(text, gold, spans(sameType))) return "found";
  return covered(text, gold, spans(touching)) ? "wrong-type" : "partial";
}

/** Compares what detection found in each document with its gold. */
export function score(
  documents: readonly CorpusDocument[],
  detected: ReadonlyMap<string, readonly Entity[]>,
): Score {
  const results: GoldResult[] = [];
  const unexpected: Unexpected[] = [];
  const predictedBy = new Map<EntityType, number>();
  for (const document of documents) {
    const predicted = detected.get(document.name) ?? [];
    for (const gold of document.gold) {
      if (gold.type === null) continue;
      results.push({
        document: document.name,
        gold,
        text: document.text.slice(gold.start, gold.end),
        outcome: outcomeOf(document.text, gold, predicted),
      });
    }
    for (const entity of predicted) {
      predictedBy.set(entity.type, (predictedBy.get(entity.type) ?? 0) + 1);
      // Anything a person marked, even a label this tool does not look for, is not a false alarm.
      if (document.gold.some((gold) => overlaps(gold, entity.span))) continue;
      unexpected.push({
        document: document.name,
        type: entity.type,
        text: entity.text,
        source: entity.source,
      });
    }
  }
  const make = (types: readonly EntityType[]): Omit<TypeScore, "type"> => {
    const mine = results.filter(({ gold }) => gold.type !== null && types.includes(gold.type));
    const count = (outcome: Outcome) => mine.filter((r) => r.outcome === outcome).length;
    const predicted = types.reduce((sum, type) => sum + (predictedBy.get(type) ?? 0), 0);
    const loose = unexpected.filter(({ type }) => types.includes(type)).length;
    const found = count("found");
    const hidden = found + count("wrong-type");
    return {
      gold: mine.length,
      found,
      partial: count("partial"),
      wrongType: count("wrong-type"),
      missed: count("missed"),
      predicted,
      unexpected: loose,
      hidden,
      recall: ratio(found, mine.length),
      hiddenRate: ratio(hidden, mine.length),
      precision: ratio(predicted - loose, predicted),
    };
  };
  const byType = ENTITY_TYPES.map((type) => ({ type, ...make([type]) })).filter(
    (row) => row.gold > 0 || row.predicted > 0,
  );
  return { byType, total: make(ENTITY_TYPES), results, unexpected };
}

/** The types whose rates are under a floor, as lines to read (counts and rates, never values). */
export function belowFloor(result: Score, minimum: Readonly<Record<string, number>>): string[] {
  const rates = [
    ["recall", "recall"],
    ["hidden", "hiddenRate"],
    ["precision", "precision"],
  ] as const;
  const lines: string[] = [];
  for (const row of [...result.byType, { type: "TOTAL", ...result.total }]) {
    for (const [name, key] of rates) {
      const floor = minimum[name];
      const rate = row[key];
      if (floor !== undefined && rate !== null && rate < floor) {
        lines.push(
          `${row.type} ${name} ${(rate * 100).toFixed(1)} % < ${(floor * 100).toFixed(1)} %`,
        );
      }
    }
  }
  return lines;
}
