import type { EntityType } from "../../../shared/entity-type.ts";
import type { Entity } from "../entity.ts";
import { normalize } from "../normalize.ts";
import { fieldMatcher } from "../recognizers/label.ts";
import { labelAbove, type TextPage } from "../text.ts";
import { institutionStart, isClinicalTerm } from "./clinical.ts";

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
 * What a model's entity cannot be (spec NER): it grows to whole words, it is cut at each line break,
 * an organization that starts with a hospital unit is cut to the institution after it, and a piece
 * is dropped if its last word has no capital, if it is only a legal form, a title or a label, if it
 * is a word of medicine, or if it lies in a kept field, such as a job title.
 */
export function screenModelEntities(page: TextPage, entities: readonly Entity[]): Entity[] {
  const context = { labelAbove: (offset: number) => labelAbove(page, offset) };
  return entities
    .flatMap((entity) => linesOf(wholeWords(page.text, entity)))
    .flatMap((line) => {
      const piece = line.type === "ORGANIZATION" ? withoutUnit(line) : line;
      return piece === undefined ? [] : [piece];
    })
    .filter((piece) => {
      const lastWord = piece.text.match(LETTERS)?.at(-1);
      if (lastWord !== undefined && !CAPITAL.test(lastWord)) return false;
      if (piece.type === "ORGANIZATION" && isLegalFormAlone(piece.text)) return false;
      if (isLabelOrTitleAlone(piece.text)) return false;
      const before = page.text.slice(Math.max(0, piece.span.start - 40), piece.span.start);
      if (isClinicalTerm(piece.type, piece.text, before)) return false;
      return CELL_GAP.test(piece.text) || !isInKeptField(page.text, piece.span.start, context);
    });
}

/** An organization that starts with a hospital unit, cut to the institution after it (NER-14). */
function withoutUnit(entity: Entity): Entity | undefined {
  const at = institutionStart(entity.text);
  if (at === undefined) return undefined;
  if (at === 0) return entity;
  const text = entity.text.slice(at);
  return {
    ...entity,
    span: { ...entity.span, start: entity.span.start + at },
    text,
    normalized: normalize({ ...entity, text }),
  };
}

/** Two letters or digits in a row: an edge between them is inside a word. */
const TWO_WORD_CHARACTERS = /^[\p{L}\p{N}]{2}$/u;
const inWord = (text: string, at: number) =>
  at > 0 && TWO_WORD_CHARACTERS.test(text.slice(at - 1, at + 1));

const LETTER = /^\p{L}$/u;
/** A hyphen between two letters joins one word: `Becton-Dickinson`, `Xeral-Cíes` (NER-17). */
const hyphenAt = (text: string, at: number) =>
  text[at] === "-" && LETTER.test(text[at - 1] ?? "") && LETTER.test(text[at + 1] ?? "");
/** The legal form right after an organization's name: `Thea S.A.`, `AlconCusí, S.A.` (NER-17). */
const LEGAL_FORM_AFTER = /^,?[ \u00A0](?:S\.?[AL]\.?U?\.?|S\.L\.N\.E\.|SLNE)(?![\p{L}\p{N}])/u;

/**
 * The entity grown to the edges of the words it starts or ends in (NER-12): `MINO` → `PALOMINO`;
 * and an organization over a hyphen inside a word and over its legal form (NER-17).
 */
function wholeWords(text: string, entity: Entity): Entity {
  // A person's hyphen is left alone: `Ziehl-Neelsen` would join an eponym to a name.
  const hyphens = entity.type === "ORGANIZATION";
  let { start, end } = entity.span;
  for (;;) {
    if (inWord(text, start)) start--;
    else if (hyphens && hyphenAt(text, start - 1)) start -= 2;
    else break;
  }
  for (;;) {
    if (inWord(text, end)) end++;
    else if (hyphens && hyphenAt(text, end)) end += 2;
    else break;
  }
  if (hyphens) end += LEGAL_FORM_AFTER.exec(text.slice(end))?.[0].length ?? 0;
  if (start === entity.span.start && end === entity.span.end) return entity;
  const grown = text.slice(start, end);
  return {
    ...entity,
    span: { ...entity.span, start, end },
    text: grown,
    normalized: normalize({ ...entity, text: grown }),
  };
}

const LEGAL_FORMS = new Set(["sl", "sa", "slu", "sau", "sll", "slne", "sc", "scoop", "cb"]);

/** Only a legal form, or a single letter, with no name before it (NER-13): `S.L.`, `.L.`. */
function isLegalFormAlone(text: string): boolean {
  const letters = (text.match(LETTERS) ?? []).join("").toLowerCase();
  return letters.length <= 1 || LEGAL_FORMS.has(letters);
}

/** Words that label a value or title a person, never a name on their own (NER-16). */
const LABEL_OR_TITLE = new Set(["dr", "dra", "sr", "sra", "don", "dona", "email", "correo"]);

/** A single letter, a title (`Dra.`) or a label (`Correo electrónico`) with nothing else. */
function isLabelOrTitleAlone(text: string): boolean {
  const words = (text.match(LETTERS) ?? []).map((word) =>
    word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(),
  );
  if (words.join("").length <= 1) return true;
  const [first = "", ...rest] = words;
  return LABEL_OR_TITLE.has(first) && rest.every((word) => word === "electronico");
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
