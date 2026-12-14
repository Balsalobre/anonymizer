import { drawPayslip } from "./payslip.ts";
import { scanPdf } from "./scan.ts";
import type { DrawnDocument } from "./sheet.ts";
import { drawTaxReturn } from "./tax-return.ts";
import { inventPerson } from "./values.ts";

export type { DrawnValue } from "./sheet.ts";

/** Relative to the root of the repository. */
export const FIXTURES_FOLDER = "test/fixtures/pdf";

export interface Fixture extends DrawnDocument {
  readonly name: string;
  /** Its pages are images only, to be read by OCR (spec OCR). */
  readonly scanned: boolean;
}

const LIGHT = { skewDegrees: 0.8, speckles: 0.005 };
const HEAVY = { skewDegrees: 0.8, speckles: 0.04 };

/** The synthetic documents (ADR 0008), always byte for byte the same. */
export async function generateFixtures(): Promise<Fixture[]> {
  const person = inventPerson();
  const payslip = await drawPayslip(person);
  const taxReturn = await drawTaxReturn(person);
  return [
    { name: "payslip.pdf", scanned: false, ...payslip },
    { name: "tax-return.pdf", scanned: false, ...taxReturn },
    {
      name: "payslip-scanned.pdf",
      scanned: true,
      bytes: await scanPdf(payslip.bytes, [LIGHT]),
      values: payslip.values,
    },
    {
      name: "tax-return-scanned.pdf",
      scanned: true,
      bytes: await scanPdf(taxReturn.bytes, [LIGHT, HEAVY]),
      values: taxReturn.values,
    },
  ];
}
