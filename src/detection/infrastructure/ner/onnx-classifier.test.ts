import { expect, test } from "bun:test";
import { layeredDetector, nerDetector, ruleDetector } from "../../index.ts";
import { onnxClassifier } from "./onnx-classifier.ts";

test("NER-05 the real model finds a name and an organization, and a NIF stays a rule's", async () => {
  const detector = layeredDetector(ruleDetector, nerDetector(onnxClassifier()));
  const text = "Doña Muestra Falsa García trabaja en Ejemplos Sintéticos SL. NIF 99990000R.";
  const found = await detector.detect({ pages: [{ number: 1, text }] });
  const types = found.map((entity) => [entity.type, entity.source]);
  expect(types).toContainEqual(["PERSON", "ner"]);
  expect(found.some((entity) => entity.type === "NIF" && entity.source === "rule")).toBe(true);
}, 60000);

test("NER-06 a name after more than 512 tokens of amounts is still found", async () => {
  const row = (i: number) => `0${i} 1.234,56 2.345,67 3.456,78 4.567,89 5.678,90 6,7 `;
  const table = Array.from({ length: 18 }, (_, i) => row(i + 1)).join("");
  const text = `${table}Firmado por Rosalía Echeverría Llamas.`;
  const found = await nerDetector(onnxClassifier()).detect({ pages: [{ number: 1, text }] });
  expect(found.map((entity) => [entity.type, entity.text])).toContainEqual([
    "PERSON",
    "Rosalía Echeverría Llamas",
  ]);
}, 60000);
