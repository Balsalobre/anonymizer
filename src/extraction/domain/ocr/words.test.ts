import { describe, expect, test } from "bun:test";
import { layOut, textOf } from "../layout/lines.ts";
import type { OcrLine, OcrWord, PixelBox } from "./ocr-line.ts";
import { type Reading, readPage, UNREADABLE } from "./words.ts";

const PAGE = { width: 1000, height: 2000 };
const DPI = 300;

function word(text: string, confidence: number, box: PixelBox): OcrWord {
  return { text, confidence, box, symbols: [] };
}

function line(...words: readonly OcrWord[]): OcrLine {
  const box = {
    left: Math.min(...words.map(({ box }) => box.left)),
    top: Math.min(...words.map(({ box }) => box.top)),
    right: Math.max(...words.map(({ box }) => box.right)),
    bottom: Math.max(...words.map(({ box }) => box.bottom)),
  };
  return { box, words };
}

const textRead = (readings: readonly Reading[]) =>
  textOf(layOut(readPage(readings, PAGE, DPI).glyphs));

describe("readPage", () => {
  test("a word becomes characters in points, with y growing upwards", () => {
    const upright = {
      quarterTurns: 0,
      lines: [line(word("AB", 96, { left: 300, top: 600, right: 360, bottom: 640 }))],
    } as const;
    const [first, second] = readPage([upright], PAGE, DPI).glyphs;
    expect(first).toEqual({
      text: "A",
      left: 72,
      right: 79.2,
      top: 336,
      bottom: 326.4,
      quarterTurns: 0,
    });
    expect(second?.left).toBe(79.2);
  });

  test("OCR-07 a word below the threshold is unreadable, and counted", () => {
    const upright: Reading = {
      quarterTurns: 0,
      lines: [
        line(
          word("9|9/9", 59, { left: 100, top: 100, right: 300, bottom: 140 }),
          word("Bien", 60, { left: 320, top: 100, right: 400, bottom: 140 }),
        ),
      ],
    };
    const read = readPage([upright], PAGE, DPI);
    expect(textOf(layOut(read.glyphs))).toBe(`${UNREADABLE} Bien`);
    expect(read.unreadableWords).toBe(1);
  });

  test("OCR-06 text turned in the margin replaces the noise read upright", () => {
    const upright: Reading = {
      quarterTurns: 0,
      lines: [
        line(
          word("NIF", 96, { left: 300, top: 100, right: 400, bottom: 140 }),
          word("Persona", 96, { left: 500, top: 100, right: 900, bottom: 140 }),
        ),
        // The margin text, read the wrong way: noise, some of it with a high confidence.
        line(word("Lu)", 0, { left: 100, top: 800, right: 140, bottom: 830 })),
        line(word("D", 92, { left: 100, top: 900, right: 140, bottom: 930 })),
        line(word("o", 94, { left: 100, top: 1300, right: 140, bottom: 1330 })),
      ],
    };
    // Turned 90° counterclockwise, the page is 2000 wide and 1000 high: the margin is near the bottom.
    const turnedBack: Reading = {
      quarterTurns: 3,
      lines: [
        line(
          word("Declarante:", 89, { left: 800, top: 860, right: 1100, bottom: 900 }),
          word("99995627E", 90, { left: 1125, top: 860, right: 1400, bottom: 900 }),
        ),
      ],
    };
    // Turned 90° clockwise: only noise, over the upright text or too short.
    const turnedOver: Reading = {
      quarterTurns: 1,
      lines: [
        line(word("2909", 78, { left: 1870, top: 500, right: 1900, bottom: 600 })),
        line(word("o", 94, { left: 100, top: 100, right: 130, bottom: 130 })),
      ],
    };
    const read = readPage([upright, turnedBack, turnedOver], PAGE, DPI);
    expect(textOf(layOut(read.glyphs))).toBe("NIF   Persona\nDeclarante: 99995627E");
    expect(read.unreadableWords).toBe(0);
  });

  test("OCR-06 a turned word under 60 or under 4 characters is not kept", () => {
    const turned: Reading = {
      quarterTurns: 3,
      lines: [
        line(
          word("Declarante:", 59, { left: 800, top: 860, right: 1100, bottom: 900 }),
          word("NIF", 96, { left: 1125, top: 860, right: 1200, bottom: 900 }),
        ),
      ],
    };
    expect(textRead([{ quarterTurns: 0, lines: [] }, turned])).toBe("");
  });

  test("OCR-05 the e-mail is repaired before unreadable words are hidden", () => {
    const upright: Reading = {
      quarterTurns: 0,
      lines: [
        line(
          word("persona.ficticia", 84, { left: 100, top: 100, right: 420, bottom: 140 }),
          word("Q", 30, { left: 430, top: 100, right: 450, bottom: 140 }),
          word("example.com", 92, { left: 460, top: 100, right: 680, bottom: 140 }),
        ),
      ],
    };
    expect(textRead([upright])).toBe("persona.ficticia@example.com");
  });
});
