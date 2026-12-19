import { describe, expect, test } from "bun:test";
import { readAmounts, readRate } from "./amounts.ts";

describe("ANA-01 amounts and rates", () => {
  test("ANA-01 amounts and rates", () => {
    expect(readAmounts("Salario base   2.100,00")).toEqual([210000]);
    expect(readAmounts("Líquido a percibir   1.883,57 €")).toEqual([188357]);
    expect(readAmounts("Resultado a devolver   0695   -312,45")).toEqual([-31245]);
    expect(readAmounts("Total   2.345,67   462,10")).toEqual([234567, 46210]);
    expect(readAmounts("Interés 0,50")).toEqual([50]);
    expect(readAmounts("Sueldo 2100,00")).toEqual([210000]);
  });

  test("ANA-01 a rate is not an amount", () => {
    expect(readAmounts("Retención IRPF 15,00 %   351,85")).toEqual([35185]);
    expect(readRate("Retención IRPF 15,00 %   351,85")).toBe(1500);
    expect(readRate("Retención IRPF 7,5%")).toBe(750);
    expect(readRate("Retención IRPF 351,85")).toBeUndefined();
  });

  test("ANA-01 codes, years and counts are not amounts", () => {
    expect(readAmounts("Retribuciones dinerarias   0003")).toEqual([]);
    expect(readAmounts("DECLARACIÓN DE LA RENTA 2025 página 28")).toEqual([]);
    expect(readAmounts("")).toEqual([]);
  });
});
