// A corpus is documents with the personal data written down by a person (the gold), to measure
// what detection finds against it. Two formats: marked text, which is how the synthetic corpus of
// this repository is written, and BRAT, which is how MEDDOCAN and many other public sets come.
import { ENTITY_TYPES, type EntityType } from "../../src/shared/entity-type.ts";

/** A piece of personal data a person marked. Offsets count UTF-16 code units; `end` is exclusive. */
export interface GoldSpan {
  /** `null` for a label the corpus has and this tool does not look for. It is still not a false positive. */
  readonly type: EntityType | null;
  readonly start: number;
  readonly end: number;
  readonly label: string;
}

export interface CorpusDocument {
  readonly name: string;
  readonly text: string;
  readonly gold: readonly GoldSpan[];
}

const MARK = /\[\[([A-Z_]+)\|((?:(?!\]\]).)*?)\]\]/gsu;

const isEntityType = (value: string): value is EntityType =>
  (ENTITY_TYPES as readonly string[]).includes(value);

/**
 * Text with the gold inline: `Titular [[PERSON|Ana Ficticia]]`. The marks come out of the text and
 * the offsets are those of the text without them. `[[SKIP|…]]` marks something that is not a
 * personal datum to look for but must not count as a false positive either.
 */
export function parseMarked(name: string, marked: string): CorpusDocument {
  let text = "";
  let last = 0;
  const gold: GoldSpan[] = [];
  for (const match of marked.matchAll(MARK)) {
    const [whole, label = "", value = ""] = match;
    text += marked.slice(last, match.index);
    const type = isEntityType(label) ? label : null;
    if (type === null && label !== "SKIP") throw new Error(`${name}: unknown type ${label}`);
    gold.push({ type, start: text.length, end: text.length + value.length, label });
    text += value;
    last = match.index + whole.length;
  }
  text += marked.slice(last);
  return { name, text, gold };
}

/**
 * BRAT spans of the same type that overlap are one piece of data counted twice (EVAL-09): they are
 * merged. Spans of other types, or with no type, are kept as they are.
 */
function mergeOverlapping(gold: readonly GoldSpan[]): GoldSpan[] {
  const merged: GoldSpan[] = [];
  for (const span of [...gold].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const at = merged.findLastIndex(
      (kept) => kept.type !== null && kept.type === span.type && span.start < kept.end,
    );
    const kept = merged[at];
    if (kept === undefined) merged.push(span);
    else merged[at] = { ...kept, end: Math.max(kept.end, span.end) };
  }
  return merged;
}

/** How the labels of a BRAT corpus map to ours. A label that is not here is not looked for. */
export type LabelMap = Readonly<Record<string, EntityType>>;

/** MEDDOCAN (Spanish clinical cases), PROFILE-NER 2019 labels. */
export const MEDDOCAN_LABELS: LabelMap = {
  NOMBRE_SUJETO_ASISTENCIA: "PERSON",
  NOMBRE_PERSONAL_SANITARIO: "PERSON",
  // FAMILIARES_SUJETO_ASISTENCIA (`madre`, `padres`) is left out on purpose: a kinship word alone
  // identifies nobody, so it is kept with no type, not looked for (EVAL-07).
  CALLE: "ADDRESS",
  TERRITORIO: "ADDRESS",
  NUMERO_TELEFONO: "PHONE",
  NUMERO_FAX: "PHONE",
  CORREO_ELECTRONICO: "EMAIL",
  CENTRO_SALUD: "ORGANIZATION",
  HOSPITAL: "ORGANIZATION",
  INSTITUCION: "ORGANIZATION",
};

/**
 * Text and its BRAT annotations (`T1<TAB>LABEL 10 20<TAB>text`). A discontinuous span
 * (`10 20;25 30`) becomes one span per part. A line that is not an entity (a note, a relation) is
 * ignored. A span whose text is not the one in the annotation is an error: the offsets are wrong.
 */
export function parseBrat(
  name: string,
  text: string,
  annotations: string,
  labels: LabelMap,
): CorpusDocument {
  const gold: GoldSpan[] = [];
  for (const line of annotations.split(/\r?\n/u)) {
    const [id = "", header = "", written = ""] = line.split("\t");
    if (!id.startsWith("T")) continue;
    const [label = "", ...ranges] = header.split(" ");
    const parts = ranges
      .join(" ")
      .split(";")
      .map((range) => range.trim().split(" ").map(Number));
    for (const [start, end] of parts) {
      if (start === undefined || end === undefined || Number.isNaN(start + end)) {
        throw new Error(`${name}: bad annotation ${id}`);
      }
      gold.push({ type: labels[label] ?? null, start, end, label });
    }
    if (parts.length === 1) {
      const [start = 0, end = 0] = parts[0] ?? [];
      if (text.slice(start, end) !== written) {
        throw new Error(`${name}: ${id} does not match the text at ${start}-${end}`);
      }
    }
  }
  return { name, text, gold: mergeOverlapping(gold) };
}
