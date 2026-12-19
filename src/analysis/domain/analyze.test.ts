import { describe, expect, test } from "bun:test";
import { type AnalyzableDocument, analyze } from "./analyze.ts";

const SUBJECT = "<NIF_e5c79e87c452>";
const OTHER = "<NIF_111111111111>";

function payslip(
  name: string,
  month: number,
  options: { subject?: string | null; year?: number; net?: string; gross?: string } = {},
): AnalyzableDocument {
  const { subject = SUBJECT, year = 2025, net = "1.883,57 €", gross = "2.345,67" } = options;
  const mm = String(month).padStart(2, "0");
  return {
    name,
    documentClass: "payslip",
    text: `Periodo: 01/${mm}/${year} a 28/${mm}/${year}
Total   ${gross}   462,10
Retención IRPF 15,00 %   351,85
Líquido a percibir   ${net}`,
    entities:
      subject === null
        ? []
        : [
            { type: "ORGANIZATION", token: "<ORGANIZATION_cd14a6007d52>", start: 10 },
            { type: "NIF", token: subject, start: 50 },
          ],
  };
}

function taxReturn(
  name: string,
  year: number,
  gross: string,
  subject = SUBJECT,
): AnalyzableDocument {
  return {
    name,
    documentClass: "tax_return",
    text: `DECLARACIÓN DE LA RENTA ${year}
Retribuciones dinerarias   0003   ${gross}
Retenciones por rendimientos del trabajo   0596   4.222,20
Resultado a devolver   0695   -312,45`,
    entities: [{ type: "NIF", token: subject, start: 5 }],
  };
}

const twelve = (year = 2025, subject = SUBJECT) =>
  Array.from({ length: 12 }, (_, i) =>
    payslip(`${year}-${String(i + 1).padStart(2, "0")}`, i + 1, { year, subject }),
  );

describe("ANA-07 the payslips of a year", () => {
  test("ANA-07 the payslips of a year", () => {
    const { taxpayers, documents } = analyze(twelve());
    expect(documents.every(({ status }) => status === "used")).toBe(true);
    expect(taxpayers).toEqual([
      {
        subject: SUBJECT,
        years: [
          {
            year: 2025,
            source: "payslips",
            incomeCents: 2814804,
            payslips: {
              count: 12,
              months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
              grossCents: 2814804,
              withholdingCents: 422220,
              netCents: 2260284,
              withholdingRate: 1500,
            },
          },
        ],
      },
    ]);
  });
});

describe("ANA-08 a tax return against the payslips", () => {
  test("ANA-08 a tax return against the payslips", () => {
    const { taxpayers } = analyze([...twelve(), taxReturn("renta", 2025, "28.148,04")]);
    const [year] = taxpayers[0]?.years ?? [];
    expect(year).toMatchObject({
      year: 2025,
      source: "tax_return",
      incomeCents: 2814804,
      taxReturn: {
        grossCents: 2814804,
        withholdingsCents: 422220,
        resultKind: "refund",
        resultCents: 31245,
        taxPaidCents: 390975,
        effectiveRate: 1389,
      },
      comparison: { grossDifferenceCents: 0, withholdingDifferenceCents: 0 },
    });
  });

  test("ANA-08 a payment adds to what was withheld", () => {
    const text = taxReturn("renta", 2025, "28.148,04");
    const paid = {
      ...text,
      text: text.text.replace("devolver   0695   -312,45", "ingresar   0695   100,00"),
    };
    const [year] = analyze([paid]).taxpayers[0]?.years ?? [];
    expect(year?.taxReturn).toMatchObject({ resultKind: "payment", taxPaidCents: 432220 });
    expect(year?.comparison).toBeUndefined();
  });
});

describe("ANA-09 one year against the last", () => {
  test("ANA-09 one year against the last", () => {
    const { taxpayers } = analyze([
      taxReturn("renta-2024", 2024, "25.000,00"),
      taxReturn("renta-2025", 2025, "28.148,04"),
    ]);
    const [first, second] = taxpayers[0]?.years ?? [];
    expect(first?.grossChange).toBeUndefined();
    expect(second?.grossChange).toBe(1259);
  });

  test("ANA-09 never between different sources", () => {
    const { taxpayers } = analyze([...twelve(2024), taxReturn("renta-2025", 2025, "28.148,04")]);
    const [first, second] = taxpayers[0]?.years ?? [];
    expect([first?.source, second?.source]).toEqual(["payslips", "tax_return"]);
    expect(second?.grossChange).toBeUndefined();
  });
});

describe("ANA-19 a gross of zero", () => {
  test("ANA-19 a gross of zero", () => {
    const { documents, taxpayers } = analyze([
      taxReturn("renta-2024", 2024, "0,00"),
      taxReturn("renta-2025", 2025, "28.148,04"),
    ]);
    expect(documents.map(({ status }) => status)).toEqual(["used", "used"]);
    const [first, second] = taxpayers[0]?.years ?? [];
    expect(first?.taxReturn?.effectiveRate).toBeUndefined();
    expect(second?.grossChange).toBeUndefined();
  });
});

describe("ANA-10 the same document twice", () => {
  test("ANA-10 the same document twice", () => {
    const { documents, taxpayers } = analyze([payslip("a", 11), payslip("b-scanned", 11)]);
    expect(documents.map(({ name, status, of }) => ({ name, status, of }))).toEqual([
      { name: "a", status: "used", of: undefined },
      { name: "b-scanned", status: "duplicate", of: "a" },
    ]);
    expect(taxpayers[0]?.years[0]?.payslips?.count).toBe(1);
  });
});

describe("ANA-11 two documents that disagree", () => {
  test("ANA-11 two documents that disagree", () => {
    const { documents } = analyze([
      payslip("a", 11),
      payslip("b", 11, { net: "1.800,00" }),
      taxReturn("c", 2025, "28.148,04"),
      taxReturn("d", 2025, "30.000,00"),
    ]);
    expect(documents.map(({ name, status, of }) => [name, status, of])).toEqual([
      ["a", "used", undefined],
      ["b", "conflict", "a"],
      ["c", "used", undefined],
      ["d", "conflict", "c"],
    ]);
  });
});

describe("ANA-12 two taxpayers", () => {
  test("ANA-12 two taxpayers", () => {
    const { taxpayers } = analyze([
      payslip("b", 1, { subject: SUBJECT }),
      payslip("a", 1, { subject: OTHER }),
    ]);
    expect(taxpayers.map(({ subject }) => subject)).toEqual([OTHER, SUBJECT]);
    expect(taxpayers.every(({ years }) => years.length === 1)).toBe(true);
  });
});

describe("ANA-13 other documents, and a document with no owner", () => {
  test("ANA-13 other documents, and a document with no owner", () => {
    const { documents, taxpayers } = analyze([
      { name: "contract", documentClass: "contract", text: "Contrato", entities: [] },
      payslip("no-owner", 3, { subject: null }),
      { name: "broken", documentClass: undefined, text: "", entities: [] },
    ]);
    expect(
      documents.map(({ name, class: kind, status, missing }) => [name, kind, status, missing]),
    ).toEqual([
      ["broken", "unknown", "unreadable", undefined],
      ["contract", "contract", "ignored", undefined],
      ["no-owner", "payslip", "incomplete", ["subject"]],
    ]);
    expect(taxpayers).toEqual([]);
  });

  test("ANA-13 a missing field is listed with the subject first", () => {
    const { documents } = analyze([
      { ...payslip("a", 3, { subject: null }), text: "Periodo: 01/03/2025 a 31/03/2025" },
    ]);
    expect(documents[0]?.missing).toEqual(["subject", "gross", "withholding", "net"]);
  });
});
