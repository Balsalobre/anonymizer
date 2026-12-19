import { describe, expect, test } from "bun:test";
import { readPayslip } from "./payslip.ts";

const PAYSLIP = `DOCUMENTO SINTÉTICO
RECIBO DE SALARIO
Periodo: 01/11/2026 a 30/11/2026
Empresa   <ORGANIZATION_cd14a6007d52>
Trabajador/a   <PERSON_aa56327f4361>
Concepto   Devengos   Deducciones
Salario base   2.100,00
Plus de transporte   245,67
Contingencias comunes   110,25
Retención IRPF 15,00 %   351,85
Total   2.345,67   462,10
Líquido a percibir   1.883,57 €
Ingreso en cuenta   <IBAN_3df610bb7458>`;

describe("ANA-02 a payslip", () => {
  test("ANA-02 a payslip", () => {
    expect(readPayslip(PAYSLIP)).toEqual({
      ok: true,
      value: {
        period: { start: "2026-11-01", end: "2026-11-30" },
        grossCents: 234567,
        deductionsCents: 46210,
        withholdingCents: 35185,
        withholdingRate: 1500,
        socialSecurityCents: 11025,
        netCents: 188357,
      },
    });
  });

  test("ANA-02 payroll software names: total devengado and a code before the label", () => {
    const text = `Periodo de liquidación: 01/03/2025 a 31/03/2025
100-SALARIO BASE   1,00   2.100,00   2.100,00
Total devengado   2.100,00
Total a deducir   400,00
I.R.P.F. 12,00 %   252,00
Líquido a percibir   1.700,00`;
    expect(readPayslip(text)).toEqual({
      ok: true,
      value: {
        period: { start: "2025-03-01", end: "2025-03-31" },
        grossCents: 210000,
        deductionsCents: 40000,
        withholdingCents: 25200,
        withholdingRate: 1200,
        netCents: 170000,
      },
    });
  });
});

describe("ANA-03 a payslip with a missing field", () => {
  test("ANA-03 a payslip with a missing field", () => {
    const text = PAYSLIP.replace(/^Periodo.*\n/m, "").replace(/^Líquido.*\n/m, "");
    expect(readPayslip(text)).toEqual({ ok: false, error: ["period", "net"] });
  });

  test("ANA-03 a period needs two valid dates", () => {
    const text = PAYSLIP.replace("01/11/2026 a 30/11/2026", "01/13/2026 a 30/11/2026");
    expect(readPayslip(text)).toEqual({ ok: false, error: ["period"] });
  });
});
