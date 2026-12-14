// A second reading for what the LSTM engine doubts (spec OCR). Tesseract's LSTM engine reads most
// text best, but invents characters when they stand far apart, as in a NIF written one character
// per box. Its older (legacy) engine reads those well, and many other things worse.
import type { OcrLine, OcrWord, PixelBox } from "./ocr-line.ts";

/** Below this confidence, an LSTM word is read again. */
export const DOUBTFUL = 75;
/** Every legacy word in its place must have at least this confidence to replace it. */
export const SURE = 85;
/** A legacy word may stick out of the LSTM word by this share of its height. */
const SLACK = 0.25;

/**
 * Each doubtful word becomes the legacy words inside its box, if the legacy engine is sure of all
 * of them or read the same characters.
 */
export function rereadDoubtful(
  lines: readonly OcrLine[],
  legacy: readonly OcrLine[],
): readonly OcrLine[] {
  const others = legacy.flatMap(({ words }) => words);
  return lines.map((line) => {
    const words = line.words.flatMap((word) => reread(word, others) ?? [word]);
    return words.length === line.words.length && words.every((w, i) => w === line.words[i])
      ? line
      : { ...line, words };
  });
}

/** What replaces a doubtful word, or nothing if it stays. */
function reread(word: OcrWord, legacy: readonly OcrWord[]): readonly OcrWord[] | undefined {
  if (word.confidence >= DOUBTFUL) return undefined;
  const inside = legacy
    .filter(({ box }) => within(box, word.box))
    .sort((a, b) => a.box.left - b.box.left);
  if (inside.length === 0) return undefined;
  if (inside.every(({ confidence }) => confidence >= SURE)) return inside;
  // Two engines that read the same characters agree: keep the legacy words, which split the
  // characters where they stand apart, at least as sure as the LSTM word was.
  if (inside.map(({ text }) => text).join("") !== word.text) return undefined;
  return inside.map((other) => ({
    ...other,
    confidence: Math.max(other.confidence, word.confidence),
  }));
}

function within(inner: PixelBox, outer: PixelBox): boolean {
  const slack = SLACK * (outer.bottom - outer.top);
  return (
    inner.left >= outer.left - slack &&
    inner.right <= outer.right + slack &&
    inner.top >= outer.top - slack &&
    inner.bottom <= outer.bottom + slack
  );
}
