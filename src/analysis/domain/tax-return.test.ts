import { describe, expect, test } from "bun:test";
import { readTaxReturn } from "./tax-return.ts";

const TAX_RETURN = `DOCUMENTO SINTÉTICO
DECLARACIÓN DE LA RENTA 2025
NIF   Apellidos y nombre
<NIF_e5c79e87c452>   <PERSON_aa56327f4361>

RENDIMIENTOS DEL TRABAJO
Retribuciones dinerarias   0003   28.148,04
Cotizaciones a la Seguridad Social   0013   1.323,00
Rendimiento neto   0022   26.825,04
Retenciones por rendimientos del trabajo   0596   4.222,20
Resultado a devolver   0695   -312,45`;

describe("ANA-04 a tax return", () => {
  test("ANA-04 a tax return", () => {
    expect(readTaxReturn(TAX_RETURN)).toEqual({
      ok: true,
      value: {
        year: 2025,
        grossCents: 2814804,
        socialSecurityCents: 132300,
        netIncomeCents: 2682504,
        withholdingsCents: 422220,
        result: { kind: "refund", cents: 31245 },
      },
    });
  });
});

describe("ANA-05 a tax return with a payment", () => {
  test("ANA-05 a tax return with a payment", () => {
    const text = TAX_RETURN.replace(
      "Resultado a devolver   0695   -312,45",
      "Resultado a ingresar   0695   1.200,00",
    );
    const read = readTaxReturn(text);
    expect(read.ok && read.value.result).toEqual({ kind: "payment", cents: 120000 });
  });
});

describe("ANA-06 a tax return with a missing field", () => {
  test("ANA-06 a tax return with a missing field", () => {
    const text = TAX_RETURN.replace("DECLARACIÓN DE LA RENTA 2025\n", "").replace(
      /^Resultado.*$/m,
      "",
    );
    expect(readTaxReturn(text)).toEqual({ ok: false, error: ["year", "result"] });
  });
});
