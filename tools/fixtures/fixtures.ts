import { drawPayslip } from "./payslip.ts";
import type { DrawnDocument } from "./sheet.ts";
import { drawTaxReturn } from "./tax-return.ts";
import { inventPerson } from "./values.ts";

export type { DrawnValue } from "./sheet.ts";

/** Relative to the root of the repository. */
export const FIXTURES_FOLDER = "test/fixtures/pdf";

export interface Fixture extends DrawnDocument {
  readonly name: string;
}

/** The synthetic documents (ADR 0008), always byte for byte the same. */
export async function generateFixtures(): Promise<Fixture[]> {
  const person = inventPerson();
  return [
    { name: "payslip.pdf", ...(await drawPayslip(person)) },
    { name: "tax-return.pdf", ...(await drawTaxReturn(person)) },
  ];
}
