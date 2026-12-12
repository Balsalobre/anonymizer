import { describe, expect, test } from "bun:test";
import type { Entity } from "../entity.ts";
import { resolveOverlaps } from "../overlap.ts";
import { chunkText, decodeEntities, type LabeledToken, readableCase, windows } from "./ner.ts";

const t = (token: string, label: string, score = 0.99): LabeledToken => ({ token, label, score });

describe("NER decoding", () => {
  test("NER-01 joins B and I tokens and word pieces into one entity", () => {
    const text = "Hola Don Ficticio Pérez";
    const tokens = [
      t("Hola", "O"),
      t("Don", "B-PER"),
      t("Fic", "I-PER"),
      t("##ticio", "I-PER"),
      t("Pérez", "I-PER"),
    ];
    const [entity] = decodeEntities(text, tokens, 1);
    expect(entity?.text).toBe("Don Ficticio Pérez");
    expect(entity).toMatchObject({ type: "PERSON", source: "ner", validated: false });
  });

  test("NER-02 splits two entities and ignores places and weak labels", () => {
    const text = "Ana trabaja en Acme en Madrid";
    const tokens = [
      t("Ana", "B-PER"),
      t("trabaja", "O"),
      t("en", "O"),
      t("Acme", "B-ORG"),
      t("en", "O"),
      t("Madrid", "B-LOC"),
    ];
    expect(decodeEntities(text, tokens, 1).map((e) => [e.type, e.text])).toEqual([
      ["PERSON", "Ana"],
      ["ORGANIZATION", "Acme"],
    ]);
    expect(decodeEntities("Ana", [t("Ana", "B-PER", 0.2)], 1)).toEqual([]);
  });

  test("NER-03 chunks keep every character", () => {
    const text = "línea uno\n".repeat(300);
    const chunks = chunkText(text, 100);
    expect(chunks.map((c) => c.text).join("")).toBe(text);
    expect(chunks.every((c) => c.text.length <= 100)).toBe(true);
  });

  test("NER-04 a rule beats a model even when the model span is longer", () => {
    const span = (start: number, end: number) => ({ page: 1, start, end });
    const ner: Entity = {
      type: "PERSON",
      span: span(0, 20),
      text: "x",
      normalized: "X",
      source: "ner",
      validated: false,
    };
    const rule: Entity = {
      type: "NIF",
      span: span(5, 10),
      text: "y",
      normalized: "Y",
      source: "rule",
      validated: true,
    };
    expect(resolveOverlaps([ner, rule])).toEqual([rule]);
  });

  test("NER-06 a text longer than the model's window is read in overlapping windows", () => {
    expect(windows(600)).toEqual([
      { start: 0, end: 510, keepFrom: 0, keepTo: 478 },
      { start: 446, end: 600, keepFrom: 478, keepTo: 600 },
    ]);
    expect(windows(510)).toEqual([{ start: 0, end: 510, keepFrom: 0, keepTo: 510 }]);
    expect(windows(0)).toEqual([]);
    for (const count of [1, 509, 511, 1020, 2000]) {
      const kept = windows(count).flatMap(({ keepFrom, keepTo }) =>
        Array.from({ length: keepTo - keepFrom }, (_, i) => keepFrom + i),
      );
      expect(kept).toEqual(Array.from({ length: count }, (_, i) => i));
      expect(windows(count).every(({ start, end }) => end - start <= 510)).toBe(true);
    }
  });

  test("NER-07 words in capitals are shown as names, with the same length", () => {
    const text = "TRABAJADOR: GARCIA PEREZ, ANTONIO JOSE";
    expect(readableCase(text)).toBe("Trabajador: Garcia Perez, Antonio Jose");
    expect(readableCase("Ana y A. GÓMEZ, NIF 12345678Z")).toBe("Ana y A. Gómez, Nif 12345678Z");
    expect(readableCase("İSTANBUL")).toBe("İstanbul");
    expect(readableCase("CİHAN")).toBe("Cİhan");
  });
});
