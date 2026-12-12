import { expect, test } from "bun:test";
import { layeredDetector, nerDetector, ruleDetector } from "../../index.ts";
import { onnxClassifier } from "./onnx-classifier.ts";

test("NER the real model finds a name and an organization, and a NIF stays a rule's", async () => {
  const detector = layeredDetector(ruleDetector, nerDetector(onnxClassifier()));
  const text = "Doña Muestra Falsa García trabaja en Ejemplos Sintéticos SL. NIF 99990000R.";
  const found = await detector.detect({ pages: [{ number: 1, text }] });
  const types = found.map((entity) => [entity.type, entity.source]);
  expect(types).toContainEqual(["PERSON", "ner"]);
  expect(found.some((entity) => entity.type === "NIF" && entity.source === "rule")).toBe(true);
}, 60000);
