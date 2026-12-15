import { expect, test } from "bun:test";
import { layeredDetector, nerDetector, ruleDetector } from "./detectors.ts";
import type { TokenClassifier } from "./ports.ts";

test("NER-07 the model reads capitals as names, and the entity keeps the original text", async () => {
  const seen: string[] = [];
  const classifier: TokenClassifier = {
    model: "fake",
    classify: async (text) => {
      seen.push(text);
      return [
        { token: "Garcia", label: "B-PER", score: 0.99 },
        { token: "Perez", label: "I-PER", score: 0.99 },
      ];
    },
  };
  const text = "TRABAJADOR: GARCIA PEREZ";
  const [entity] = await nerDetector(classifier).detect({ pages: [{ number: 1, text }] });
  expect(seen).toEqual(["Trabajador: Garcia Perez"]);
  expect(entity).toMatchObject({
    type: "PERSON",
    text: "GARCIA PEREZ",
    span: { start: 12, end: 24 },
  });
});

/** A model that labels these words, in order, and nothing else. */
const labelling = (...words: [token: string, label: string][]): TokenClassifier => ({
  model: "fake",
  classify: async () => words.map(([token, label]) => ({ token, label, score: 0.99 })),
});

test("NER-09 an entity across lines is judged line by line", async () => {
  const text = "Trabajador/a   FICTICIA EJEMPLAR, PERSONA\nCentro de trabajo   1";
  const classifier = labelling(
    ["Ficticia", "B-PER"],
    ["Ejemplar", "I-PER"],
    [",", "I-PER"],
    ["Persona", "I-PER"],
    ["Centro", "I-PER"],
    ["de", "I-PER"],
    ["trabajo", "I-PER"],
  );
  const found = await nerDetector(classifier).detect({ pages: [{ number: 1, text }] });
  expect(found.map(({ type, text }) => [type, text])).toEqual([
    ["PERSON", "FICTICIA EJEMPLAR, PERSONA"],
  ]);
});

test.each([
  [
    "Puesto trabajo   FULLSTACK DEVELOPER   Cód. trab.   430",
    [
      ["Fullstack", "B-ORG"],
      ["Developer", "I-ORG"],
    ],
  ],
  [
    "Categoría: TÉCNICO SUPERIOR",
    [
      ["Técnico", "B-ORG"],
      ["Superior", "I-ORG"],
    ],
  ],
  ["Puesto: Analista 12345678Z", [["Analista", "B-ORG"]]],
] as [string, [string, string][]][])("NER-11 a job title is kept: %j", async (text, words) => {
  const detector = layeredDetector(ruleDetector, nerDetector(labelling(...words)));
  const found = await detector.detect({ pages: [{ number: 1, text }] });
  expect(found.filter(({ source }) => source === "ner")).toEqual([]);
  if (text.includes("12345678Z")) expect(found.map(({ type }) => type)).toEqual(["NIF"]);
});
