import type { Glyph } from "../../src/domain/layout/lines.ts";

export const SIZE = 10;
const WIDTH = SIZE / 2;

export interface Style {
  readonly size?: number;
  /** Extra space after each character, as a fraction of the size. */
  readonly tracking?: number;
}

/** Draws `text` from (x, y) on the baseline; y grows upwards. A space only moves the pen. */
export function draw(text: string, x: number, y: number, style: Style = {}): Glyph[] {
  const size = style.size ?? SIZE;
  const glyphs: Glyph[] = [];
  let pen = x;
  for (const character of text) {
    if (character !== " ") {
      glyphs.push({
        text: character,
        left: pen,
        right: pen + size / 2,
        bottom: y,
        top: y + size,
        quarterTurns: 0,
      });
    }
    pen += size / 2 + (style.tracking ?? 0) * size;
  }
  return glyphs;
}

/** One character per box of `pitch` points, each centered in its box. */
export function boxes(text: string, x: number, y: number, pitch: number): Glyph[] {
  return [...text].map((character, index) => {
    const width = /\d/u.test(character) ? WIDTH : WIDTH * 1.6;
    const middle = x + index * pitch + pitch / 2;
    return {
      text: character,
      left: middle - width / 2,
      right: middle + width / 2,
      bottom: y,
      top: y + SIZE,
      quarterTurns: 0,
    };
  });
}
