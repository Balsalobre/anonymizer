import { describe, expect, test } from "bun:test";
import type { OcrLine, OcrWord } from "./ocr-line.ts";
import { repairEmails } from "./repairs.ts";

/** Words side by side, 10 pixels apart, each 20 pixels per character. */
function line(...words: readonly [text: string, confidence: number][]): OcrLine {
  let left = 0;
  const placed: OcrWord[] = words.map(([text, confidence]) => {
    const right = left + 20 * [...text].length;
    const word = { text, confidence, box: { left, top: 0, right, bottom: 30 }, symbols: [] };
    left = right + 10;
    return word;
  });
  return { box: { left: 0, top: 0, right: left - 10, bottom: 30 }, words: placed };
}

describe("repairEmails", () => {
  test("OCR-05 a letter between the user and the domain is the @", () => {
    const repaired = repairEmails(
      line(["Correo", 96], ["persona.ficticia", 84], ["Q", 30], ["example.com", 92]),
    );
    expect(repaired.words.map(({ text }) => text)).toEqual([
      "Correo",
      "persona.ficticia@example.com",
    ]);
    const email = repaired.words[1];
    expect(email?.confidence).toBe(84);
    expect(email?.box).toEqual({ left: 130, top: 0, right: 710, bottom: 30 });
  });

  test("OCR-05 an @ read right is left alone", () => {
    const right = line(["persona.ficticia@example.com", 90]);
    expect(repairEmails(right)).toEqual(right);
  });

  test("OCR-05 words that are not an address are not changed", () => {
    const words = line(["Ver", 96], ["anexo", 96], ["3", 96], ["de", 96], ["5", 96]);
    expect(repairEmails(words)).toEqual(words);
  });
});
