import type { EntityType } from "../../../shared/entity-type.ts";
import type { Entity } from "../entity.ts";
import { normalize } from "../normalize.ts";
import { fieldMatcher } from "../recognizers/label.ts";
import { labelAbove, type TextPage } from "../text.ts";

/** One piece of text the model labelled, as the model writes the label (`B-PER`, `I-ORG`, `O`). */
export interface LabeledToken {
  /** The token as the tokenizer prints it; word pieces start with `##`. */
  readonly token: string;
  readonly label: string;
  readonly score: number;
}

const TYPES: Readonly<Record<string, EntityType>> = { PER: "PERSON", ORG: "ORGANIZATION" };

/** Below this, a label is not trusted. */
const MIN_SCORE = 0.5;

/** Puts each token back in the text, in order. Tokens that cannot be found are skipped. */
function align(text: string, tokens: readonly LabeledToken[]) {
  const found: { start: number; end: number; token: LabeledToken }[] = [];
  let cursor = 0;
  for (const token of tokens) {
    const piece = token.token.replace(/^##/, "");
    if (piece === "" || piece.startsWith("[")) continue;
    const start = text.indexOf(piece, cursor);
    if (start < 0) continue;
    cursor = start + piece.length;
    found.push({ start, end: cursor, token });
  }
  return found;
}

/** Turns labelled tokens into entities with offsets in `text`, joining B/I runs of one type. */
export function decodeEntities(
  text: string,
  tokens: readonly LabeledToken[],
  page: number,
): Entity[] {
  const entities: Entity[] = [];
  let open: { type: EntityType; start: number; end: number } | undefined;
  const close = () => {
    if (open !== undefined) {
      const value = text.slice(open.start, open.end);
      entities.push({
        type: open.type,
        span: { page, start: open.start, end: open.end },
        text: value,
        normalized: normalize({ type: open.type, text: value, validated: false }),
        source: "ner",
        validated: false,
      });
    }
    open = undefined;
  };
  for (const { start, end, token } of align(text, tokens)) {
    const [prefix, kind] = token.label.split("-");
    const type = kind === undefined ? undefined : TYPES[kind];
    if (type === undefined || token.score < MIN_SCORE) {
      close();
      continue;
    }
    const continues = open?.type === type && (prefix === "I" || token.token.startsWith("##"));
    if (continues && open !== undefined) open.end = end;
    else {
      close();
      open = { type, start, end };
    }
  }
  close();
  return entities;
}

/** Tokens the model reads at once, besides its two special tokens (spec NER). */
export const WINDOW = 510;
const WINDOW_OVERLAP = 64;

/** Part of a token list read in one go. Labels are kept only from `keepFrom` to `keepTo`. */
export interface Window {
  readonly start: number;
  readonly end: number;
  readonly keepFrom: number;
  readonly keepTo: number;
}

/**
 * Covers `count` tokens with overlapping windows. Each token takes its label from the window where
 * it is furthest from an edge: where two windows overlap, the border is in the middle.
 */
export function windows(count: number, size = WINDOW, overlap = WINDOW_OVERLAP): Window[] {
  const spans: { start: number; end: number }[] = [];
  for (let start = 0; start < count; start += size - overlap) {
    const end = Math.min(start + size, count);
    spans.push({ start, end });
    if (end === count) break;
  }
  return spans.map(({ start, end }, i) => {
    const previous = spans[i - 1];
    const next = spans[i + 1];
    return {
      start,
      end,
      keepFrom: previous === undefined ? start : Math.floor((start + previous.end) / 2),
      keepTo: next === undefined ? end : Math.floor((next.start + end) / 2),
    };
  });
}

/**
 * Writes each word in capitals as a name (`GARCIA` becomes `Garcia`), because the model learnt names
 * written that way. A letter whose lower case has another length stays, so offsets never move.
 */
export function readableCase(text: string): string {
  return text.replace(/[\p{L}\p{N}]+/gu, (word) => {
    const letters = word.match(/\p{L}/gu) ?? [];
    const inCapitals = letters.length >= 2 && !/\p{N}/u.test(word) && word === word.toUpperCase();
    if (!inCapitals || word === word.toLowerCase()) return word;
    const [first = "", ...rest] = word;
    return (
      first +
      rest
        .map((character) => {
          const lower = character.toLowerCase();
          return lower.length === character.length ? lower : character;
        })
        .join("")
    );
  });
}

/** Cuts a page into pieces the model can read, at line breaks where it can. */
export function chunkText(text: string, maxLength = 1000): { offset: number; text: string }[] {
  const chunks: { offset: number; text: string }[] = [];
  let offset = 0;
  while (offset < text.length) {
    let end = Math.min(offset + maxLength, text.length);
    if (end < text.length) {
      const lineBreak = text.lastIndexOf("\n", end);
      const space = text.lastIndexOf(" ", end);
      const cut = lineBreak > offset ? lineBreak : space;
      if (cut > offset) end = cut + 1;
    }
    chunks.push({ offset, text: text.slice(offset, end) });
    offset = end;
  }
  return chunks;
}

/** Labels of fields kept for analysis: a model's entity inside one is dropped (spec NER). */
const KEPT_FIELD_LABELS = [
  "puesto",
  "puesto de trabajo",
  "puesto trabajo",
  "categoria",
  "categoria profesional",
  "grupo profesional",
  "ocupacion",
];
const isInKeptField = fieldMatcher(...KEPT_FIELD_LABELS);

/** A word of letters; a name ends with one that has a capital. */
const LETTERS = /\p{L}+/gu;
const CAPITAL = /\p{Lu}/u;
/** A gap between cells: a piece that spans one is not wholly inside a field. */
const CELL_GAP = /[ \u00A0]{2,}|\t/;

/**
 * What a model's entity cannot be (spec NER): it is cut at each line break, and a piece is dropped
 * if its last word has no capital or if it lies in a kept field, such as a job title.
 */
export function screenModelEntities(page: TextPage, entities: readonly Entity[]): Entity[] {
  const context = { labelAbove: (offset: number) => labelAbove(page, offset) };
  return entities.flatMap((entity) =>
    linesOf(entity).filter((piece) => {
      const lastWord = piece.text.match(LETTERS)?.at(-1);
      if (lastWord !== undefined && !CAPITAL.test(lastWord)) return false;
      return CELL_GAP.test(piece.text) || !isInKeptField(page.text, piece.span.start, context);
    }),
  );
}

/** One piece of the entity per line, without spaces at either end. */
function linesOf(entity: Entity): Entity[] {
  if (!/[\r\n]/.test(entity.text)) return [entity];
  const pieces: Entity[] = [];
  for (const line of entity.text.matchAll(/[^\r\n]+/g)) {
    const text = line[0].trim();
    if (text === "") continue;
    const start = entity.span.start + line.index + line[0].indexOf(text);
    pieces.push({
      ...entity,
      span: { ...entity.span, start, end: start + text.length },
      text,
      normalized: normalize({ ...entity, text }),
    });
  }
  return pieces;
}
