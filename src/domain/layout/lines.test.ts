import { describe, expect, test } from "bun:test";
import { type Glyph, layOut, textOf } from "./lines.ts";

const SIZE = 10;
const WIDTH = SIZE / 2;

interface Style {
  readonly size?: number;
  /** Extra space after each character, as a fraction of the size. */
  readonly tracking?: number;
}

/** Draws `text` from (x, y) on the baseline; y grows upwards. A space only moves the pen. */
function draw(text: string, x: number, y: number, style: Style = {}): Glyph[] {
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
function boxes(text: string, x: number, y: number, pitch: number): Glyph[] {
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

function turnLeft(glyph: Glyph): Glyph {
  return { ...glyph, quarterTurns: 1 };
}

const text = (glyphs: readonly Glyph[]) => textOf(layOut(glyphs));

describe("layOut", () => {
  test("EXT-01 a label and a value drawn apart read as one line", () => {
    const glyphs = [
      ...draw("NIF", 50, 700),
      ...draw("Código postal", 50, 680),
      ...draw("12345678Z", 200, 700),
      ...draw("28013", 200, 680),
    ];
    expect(text(glyphs)).toBe("NIF   12345678Z\nCódigo postal   28013");
  });

  test("EXT-01 it does not depend on the order the characters come in", () => {
    const glyphs = [...draw("NIF", 50, 700), ...draw("12345678Z", 200, 700)];
    expect(text([...glyphs].reverse())).toBe(text(glyphs));
  });

  test("EXT-02 letter-spaced text has no extra spaces", () => {
    expect(text(draw("CIF A58818501", 50, 700, { tracking: 0.1 }))).toBe("CIF A58818501");
  });

  test("EXT-02 two cells are three spaces apart", () => {
    const glyphs = [...draw("Nombre", 50, 700), ...draw("Persona", 150, 700)];
    expect(text(glyphs)).toBe("Nombre   Persona");
  });

  test("EXT-02 baselines one point apart are one line", () => {
    const glyphs = [...draw("Nombre", 50, 700), ...draw("Persona", 85, 701)];
    expect(text(glyphs)).toBe("Nombre Persona");
  });

  test("EXT-02 lines further apart than half a height are two", () => {
    const glyphs = [...draw("Uno", 50, 700), ...draw("Dos", 50, 694)];
    expect(text(glyphs)).toBe("Uno\nDos");
  });

  test("EXT-03 one character per box is joined", () => {
    expect(text(boxes("87654321X", 50, 700, 14))).toBe("87654321X");
  });

  test("EXT-03 four characters keep their spaces", () => {
    expect(text(boxes("abcd", 50, 700, 14))).toBe("a b c d");
  });

  test("EXT-03 boxes that are not equally apart are not joined", () => {
    const uneven = boxes("87654321X", 50, 700, 14).map((glyph, index) =>
      index % 2 ? { ...glyph, left: glyph.left + 3, right: glyph.right + 3 } : glyph,
    );
    expect(text(uneven)).toContain(" ");
  });

  test("EXT-03 the boxes are joined to nothing else", () => {
    const glyphs = [...draw("NIF", 50, 700), ...boxes("87654321X", 100, 700, 14)];
    expect(text(glyphs)).toBe("NIF   87654321X");
  });

  test("EXT-04 turned text goes after the rest", () => {
    const margin = draw("12345678Z", 0, 100).map((glyph) => ({
      ...turnLeft(glyph),
      // Turned a quarter, the text runs upwards along x = 30 with its top towards the left.
      left: 20,
      right: 30,
      bottom: 100 + (glyph.left - 0),
      top: 100 + (glyph.right - 0),
    }));
    const glyphs = [...margin, ...draw("Renta", 50, 700)];
    expect(text(glyphs)).toBe("Renta\n12345678Z");
  });

  test("EXT-04 upside-down text is read from its own side", () => {
    const upsideDown = draw("12345678Z", 0, 0).map((glyph) => ({
      ...glyph,
      quarterTurns: 2 as const,
      left: -glyph.right,
      right: -glyph.left,
      bottom: -glyph.top,
      top: -glyph.bottom,
    }));
    expect(text(upsideDown)).toBe("12345678Z");
  });

  test("EXT-07 invisible characters are dropped", () => {
    const glyphs = [...draw("1234", 50, 700), ...draw("5678Z", 70, 700)];
    const hyphen: Glyph = { ...(glyphs[3] as Glyph), text: "­", left: 70, right: 70 };
    expect(text([...glyphs, hyphen])).toBe("12345678Z");
  });

  test("EXT-07 an accent drawn apart is joined to its letter", () => {
    const glyphs = draw("Jose", 50, 700);
    const e = glyphs[3] as Glyph;
    const accent: Glyph = { ...e, text: "́", left: e.right, right: e.right };
    expect(text([...glyphs, accent])).toBe("José");
    expect(text([...glyphs, accent])).toBe("José");
  });

  test("EXT-07 a non-breaking space is a space", () => {
    const glyphs = [...draw("Calle", 50, 700), ...draw("Mayor", 80, 700)];
    const space: Glyph = { ...(glyphs[4] as Glyph), text: " ", left: 75, right: 80 };
    expect(text([...glyphs, space])).toBe("Calle Mayor");
  });

  test("a page with nothing on it has no rows", () => {
    expect(layOut([])).toEqual([]);
    expect(textOf([])).toBe("");
  });

  test("rows tell where each cell is, for labels above values", () => {
    const rows = layOut([...draw("NIF", 50, 700), ...draw("12345678Z", 200, 700)]);
    expect(rows).toEqual([
      {
        turned: false,
        cells: [
          { text: "NIF", left: 50, right: 65 },
          { text: "12345678Z", left: 200, right: 245 },
        ],
      },
    ]);
  });
});
