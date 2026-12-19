import { describe, expect, test } from "bun:test";
import { readClass } from "./classify.ts";

const text = "CONTRATO DE ALQUILER DE VIVIENDA\nEl arrendador cede el uso de la vivienda.";

describe("LLM-20 a class for what fingerprints left as other", () => {
  test("LLM-20 a class with a phrase of the text stands", () => {
    expect(
      readClass('{"class":"contract","phrase":"Contrato de alquiler de vivienda"}', text),
    ).toEqual({
      class: "contract",
      method: "llm",
      phrase: "Contrato de alquiler de vivienda",
    });
  });

  test("LLM-20 other needs no phrase", () => {
    expect(readClass('{"class":"other","phrase":""}', text)).toEqual({
      class: "other",
      method: "llm",
    });
  });
});

describe("LLM-22 a class outside the list, or with no support", () => {
  test("LLM-22 a class that is not in the list", () => {
    expect(readClass('{"class":"insurance","phrase":"x"}', text)).toEqual({
      class: "other",
      method: "llm",
      rejected: "class",
    });
  });

  test("LLM-22 a phrase that is not in the text", () => {
    expect(readClass('{"class":"payslip","phrase":"Líquido a percibir"}', text)).toEqual({
      class: "other",
      method: "llm",
      rejected: "phrase",
    });
  });

  test("LLM-22 a reply that is not what was asked", () => {
    expect(readClass("not json", text)).toEqual({
      class: "other",
      method: "llm",
      rejected: "unreadable",
    });
  });
});
