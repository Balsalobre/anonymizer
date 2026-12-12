import { describe, expect, test } from "bun:test";
import type { Entity } from "../entity.ts";
import { resolveOverlaps } from "../overlap.ts";
import { chunkText, decodeEntities, type LabeledToken } from "./ner.ts";

const t = (token: string, label: string, score = 0.99): LabeledToken => ({ token, label, score });

describe("NER decoding", () => {
  test("joins B and I tokens and word pieces into one entity", () => {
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

  test("splits two entities and ignores places and weak labels", () => {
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

  test("chunks keep every character", () => {
    const text = "línea uno\n".repeat(300);
    const chunks = chunkText(text, 100);
    expect(chunks.map((c) => c.text).join("")).toBe(text);
    expect(chunks.every((c) => c.text.length <= 100)).toBe(true);
  });

  test("a rule beats a model even when the model span is longer", () => {
    const span = (start: number, end: number) => ({ page: 1, start, end });
    const ner: Entity = {
      type: "PERSON",
      span: span(0, 20),
      text: "x",
      source: "ner",
      validated: false,
    };
    const rule: Entity = {
      type: "NIF",
      span: span(5, 10),
      text: "y",
      source: "rule",
      validated: true,
    };
    expect(resolveOverlaps([ner, rule])).toEqual([rule]);
  });
});
