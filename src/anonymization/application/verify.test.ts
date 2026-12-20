import { expect, test } from "bun:test";
import type { Entity } from "../../detection/index.ts";
import { countSurvivors } from "./verify.ts";

const person = (text: string): Entity => ({
  type: "PERSON",
  span: { page: 1, start: 0, end: text.length },
  text,
  normalized: text,
  source: "ner",
  validated: false,
});

test("VER-01 finds a value that survived, as a whole word only", () => {
  expect(countSurvivors(["Hola <PERSON_1>, Ficticio Pérez"], [person("Ficticio Pérez")])).toBe(1);
  expect(countSurvivors(["Hola <PERSON_1>"], [person("Ficticio Pérez")])).toBe(0);
  expect(countSurvivors(["Ananas"], [person("Ana")])).toBe(0);
  expect(countSurvivors(["a", "Ana."], [person("Ana")])).toBe(1);
});

test("VER-03 what a token says is not a survivor, the same word outside it is", () => {
  const town: Entity = { ...person("Madrid"), type: "ADDRESS", source: "rule" };
  expect(countSurvivors(["C.P. <POSTCODE=Madrid>, <ADDRESS_0123456789ab>"], [town])).toBe(0);
  expect(countSurvivors(["C.P. <POSTCODE=Madrid>, Madrid"], [town])).toBe(1);
  expect(countSurvivors(["<PERSON=Madrid y Ana>"], [town])).toBe(0);
  expect(countSurvivors(['{"generalized": "Madrid", "token": "<POSTCODE=Madrid>"}'], [town])).toBe(
    0,
  );
});
