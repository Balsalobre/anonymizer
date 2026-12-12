import { expect, test } from "bun:test";
import { nerDetector } from "./detectors.ts";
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
