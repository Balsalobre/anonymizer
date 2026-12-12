import type { Entity, EntityType } from "../entity.ts";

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
      entities.push({
        type: open.type,
        span: { page, start: open.start, end: open.end },
        text: text.slice(open.start, open.end),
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
