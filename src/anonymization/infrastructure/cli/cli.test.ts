import { describe, expect, test } from "bun:test";
import { doneLine } from "./cli.ts";

const done = {
  status: "done",
  name: "nomina.pdf",
  entities: 12,
  notValidated: 1,
  pagesWithoutText: [],
  pagesReadByOcr: [],
  unreadableWords: 0,
} as const;

describe("doneLine", () => {
  test("OCR-02 it says which pages OCR read, and how many words it could not", () => {
    expect(doneLine({ ...done, pagesReadByOcr: [1, 2], unreadableWords: 3 })).toBe(
      "ok nomina.pdf: 12 entities (1 not validated); read by OCR: pages 1, 2; 3 unreadable words",
    );
  });

  test("OCR-07 one unreadable word", () => {
    expect(doneLine({ ...done, pagesReadByOcr: [2], unreadableWords: 1 })).toBe(
      "ok nomina.pdf: 12 entities (1 not validated); read by OCR: pages 2; 1 unreadable word",
    );
  });

  test("OCR-02 nothing about OCR when it read no page", () => {
    expect(doneLine(done)).toBe("ok nomina.pdf: 12 entities (1 not validated)");
  });

  test("EXT-08 pages without text go before the pages read by OCR", () => {
    expect(doneLine({ ...done, pagesWithoutText: [3], pagesReadByOcr: [2] })).toBe(
      "ok nomina.pdf: 12 entities (1 not validated); no text on pages 3; read by OCR: pages 2",
    );
  });
});
