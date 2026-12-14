import { describe, expect, test } from "bun:test";
import type { OcrLine, OcrWord, PixelBox } from "./ocr-line.ts";
import { rereadDoubtful } from "./reread.ts";

function word(text: string, confidence: number, box: PixelBox): OcrWord {
  return { text, confidence, box, symbols: [] };
}

const LINE_BOX = { left: 280, top: 460, right: 1600, bottom: 520 };
const lstm: OcrLine = {
  box: LINE_BOX,
  words: [
    word("99", 68, { left: 287, top: 462, right: 365, bottom: 493 }),
    word("9956827E", 68, { left: 404, top: 463, right: 774, bottom: 497 }),
    word("Persona", 96, { left: 1104, top: 472, right: 1251, bottom: 505 }),
  ],
};

/** What the legacy engine read of the same page, one word per character in the boxes. */
const legacy: OcrLine[] = [
  {
    box: LINE_BOX,
    words: [
      word("9", 93, { left: 290, top: 464, right: 310, bottom: 492 }),
      word("9", 90, { left: 345, top: 464, right: 364, bottom: 492 }),
      ...[..."99562"].map((character, index) =>
        word(character, 94, {
          left: 405 + index * 58,
          top: 465,
          right: 425 + index * 58,
          bottom: 495,
        }),
      ),
      word("7", 97, { left: 695, top: 465, right: 715, bottom: 495 }),
      word("E", 96, { left: 752, top: 465, right: 772, bottom: 495 }),
      word("Pers0na", 80, { left: 1104, top: 472, right: 1251, bottom: 505 }),
    ],
  },
];

describe("rereadDoubtful", () => {
  test("OCR-11 a doubtful word becomes what the legacy engine is sure of in its box", () => {
    const [line] = rereadDoubtful([lstm], legacy);
    expect(line?.words.map(({ text }) => text)).toEqual([
      "9",
      "9",
      "9",
      "9",
      "5",
      "6",
      "2",
      "7",
      "E",
      "Persona",
    ]);
  });

  test("OCR-11 a word read with 75 or more is not read again", () => {
    const sure = { ...lstm, words: lstm.words.map((w) => ({ ...w, confidence: 75 })) };
    expect(rereadDoubtful([sure], legacy)).toEqual([sure]);
  });

  test("OCR-11 if the legacy engine is not sure of every word in the box, the word stays", () => {
    const unsure = legacy.map((line) => ({
      ...line,
      words: line.words.map((w) => (w.text === "6" ? { ...w, confidence: 84 } : w)),
    }));
    const [line] = rereadDoubtful([lstm], unsure);
    expect(line?.words.map(({ text }) => text)).toEqual(["9", "9", "9956827E", "Persona"]);
  });

  test("OCR-11 if both engines read the same characters, the legacy words are taken, as sure as the LSTM one", () => {
    const agreeing = legacy.map((line) => ({
      ...line,
      words: line.words.map((w, index) => (index === 1 ? { ...w, confidence: 40 } : w)),
    }));
    const [line] = rereadDoubtful([lstm], agreeing);
    expect(line?.words.slice(0, 2).map(({ text, confidence }) => [text, confidence])).toEqual([
      ["9", 93],
      ["9", 68],
    ]);
  });

  test("OCR-11 if the legacy engine read nothing there, the word stays", () => {
    expect(rereadDoubtful([lstm], [])).toEqual([lstm]);
  });
});
