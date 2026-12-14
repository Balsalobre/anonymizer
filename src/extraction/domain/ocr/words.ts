// From what OCR read to characters with positions, for the same layout as a page with text
// (spec OCR, EXT). Pure: the engine is behind a port; here are only its words.
import type { Glyph } from "../layout/lines.ts";
import type { OcrLine, OcrSymbol, OcrWord, PixelBox } from "./ocr-line.ts";
import { repairEmails } from "./repairs.ts";

/**
 * One reading of the page: upright (0), or turned so that text turned 90° (1) or 270° (3)
 * counterclockwise on the page stands upright. Its boxes are in the image that was read.
 */
export interface Reading {
  readonly quarterTurns: 0 | 1 | 3;
  readonly lines: readonly OcrLine[];
}

export interface ReadPage {
  readonly glyphs: readonly Glyph[];
  readonly readableWords: number;
  readonly unreadableWords: number;
}

/** What takes the place of a word read with too little confidence. */
export const UNREADABLE = "<UNREADABLE>";
/** Below this confidence, a word is unreadable. */
export const MIN_CONFIDENCE = 60;
/** A turned word is kept only from this length: shorter ones are mostly noise. */
const MIN_TURNED_LENGTH = 4;
/** An upright word this long and readable is text, not noise of a turned line. */
const MIN_UPRIGHT_LENGTH = 2;

interface Placed {
  readonly word: OcrWord;
  readonly quarterTurns: 0 | 1 | 3;
  /** In the upright page. */
  readonly box: PixelBox;
  readonly glyphs: readonly Glyph[];
}

/** The characters of a page from its readings, the upright one first. */
export function readPage(
  readings: readonly Reading[],
  page: { readonly width: number; readonly height: number },
  dpi: number,
): ReadPage {
  const placed = readings.flatMap((reading) => place(reading, page, dpi));
  const upright = placed.filter(({ quarterTurns }) => quarterTurns === 0);
  const turned = placed
    .filter(({ quarterTurns }) => quarterTurns !== 0)
    .filter(({ word }) => word.confidence >= MIN_CONFIDENCE && length(word) >= MIN_TURNED_LENGTH)
    .filter(({ box }) => !upright.some((u) => isText(u.word) && overlaps(u.box, box)));
  const kept = [
    ...upright.filter(({ box }) => !turned.some((t) => overlaps(t.box, box))),
    ...turned,
  ];
  const unreadableWords = kept.filter(({ word }) => word.confidence < MIN_CONFIDENCE).length;
  return {
    glyphs: kept.flatMap(({ glyphs }) => glyphs),
    readableWords: kept.length - unreadableWords,
    unreadableWords,
  };
}

function place(
  { quarterTurns, lines }: Reading,
  page: { readonly width: number; readonly height: number },
  dpi: number,
): Placed[] {
  const toPage = (box: PixelBox) => onPage(box, quarterTurns, page);
  const toPoints = (box: PixelBox, text: string): Glyph => ({
    text,
    left: (box.left * 72) / dpi,
    right: (box.right * 72) / dpi,
    top: ((page.height - box.top) * 72) / dpi,
    bottom: ((page.height - box.bottom) * 72) / dpi,
    quarterTurns,
  });
  return lines.map(repairEmails).flatMap((line) =>
    line.words.map((word) => ({
      word,
      quarterTurns,
      box: toPage(word.box),
      glyphs: characters(word, line.box).map(({ text, box }) => toPoints(toPage(box), text)),
    })),
  );
}

/**
 * The characters of a word, each as tall as its line, so the layout sees one line. Without
 * symbols, or when the word is unreadable, its box is shared out evenly.
 */
function characters(word: OcrWord, line: PixelBox): OcrSymbol[] {
  const { top, bottom } = line;
  const readable = word.confidence >= MIN_CONFIDENCE;
  const text = readable ? word.text : UNREADABLE;
  const symbols = readable && [...word.text].length === word.symbols.length ? word.symbols : [];
  if (symbols.length > 0) {
    // Edges halfway between neighbours: no gap inside a word.
    return symbols.map((symbol, index) => ({
      text: symbol.text,
      box: {
        top,
        bottom,
        left: index === 0 ? word.box.left : middle(symbols[index - 1]?.box, symbol.box),
        right:
          index === symbols.length - 1
            ? word.box.right
            : middle(symbol.box, symbols[index + 1]?.box),
      },
    }));
  }
  const parts = [...text];
  const width = (word.box.right - word.box.left) / parts.length;
  return parts.map((part, index) => ({
    text: part,
    box: {
      top,
      bottom,
      left: word.box.left + index * width,
      right: word.box.left + (index + 1) * width,
    },
  }));
}

function middle(left: PixelBox | undefined, right: PixelBox | undefined): number {
  if (!left || !right) throw new Error("a symbol without a neighbour");
  return (left.right + right.left) / 2;
}

/** A box of a turned reading, in the upright page. */
function onPage(
  box: PixelBox,
  quarterTurns: 0 | 1 | 3,
  page: { readonly width: number; readonly height: number },
): PixelBox {
  switch (quarterTurns) {
    case 0:
      return box;
    // Read after turning the page clockwise.
    case 1:
      return {
        left: box.top,
        right: box.bottom,
        top: page.height - box.right,
        bottom: page.height - box.left,
      };
    // Read after turning the page counterclockwise.
    case 3:
      return {
        left: page.width - box.bottom,
        right: page.width - box.top,
        top: box.left,
        bottom: box.right,
      };
  }
}

function overlaps(a: PixelBox, b: PixelBox): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function isText(word: OcrWord): boolean {
  return word.confidence >= MIN_CONFIDENCE && length(word) >= MIN_UPRIGHT_LENGTH;
}

function length(word: OcrWord): number {
  return [...word.text].length;
}
