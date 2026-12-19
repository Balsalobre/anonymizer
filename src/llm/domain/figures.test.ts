import { describe, expect, test } from "bun:test";
import { amountsOf, ratesOf, unfoundFigures } from "./figures.ts";

describe("LLM-12 figures come from the analysis", () => {
  test("LLM-12 amounts and rates are read however they are written", () => {
    expect([...amountsOf("1.883,57 € y 1883.57 y -312,45")]).toEqual([188357, 31245]);
    expect([...ratesOf("15,00 % y 15 % y 7,5%")]).toEqual([1500, 750]);
  });

  test("LLM-12 a figure of a document or of the facts is found; any other is not", () => {
    const sources = ["Retención IRPF 15,00 %   351,85"];
    const facts = '{"withholdingCents":71185,"withholdingRate":1500}';
    expect(unfoundFigures("Retuvo 351,85 € al 15 %", sources, facts)).toEqual([]);
    expect(unfoundFigures("En total 711,85 €, un 15,00 %", sources, facts)).toEqual([]);
    expect(unfoundFigures("En total 4.500,00 €", sources, facts)).toEqual(["4.500,00"]);
    expect(unfoundFigures("Un 21 %", sources, facts)).toEqual(["21 %"]);
  });
});
