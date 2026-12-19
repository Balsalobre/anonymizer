import { err, ok, type Result } from "../../shared/result.ts";
import { readRate } from "./amounts.ts";
import { findLine, type Line, readLines } from "./lines.ts";

/** What a payslip says, in cents and in hundredths of a per cent (spec ANA). */
export interface Payslip {
  readonly period: { readonly start: string; readonly end: string };
  readonly grossCents: number;
  readonly deductionsCents?: number;
  readonly withholdingCents: number;
  readonly withholdingRate?: number;
  readonly socialSecurityCents?: number;
  readonly netCents: number;
}

const PERIOD = ["periodo", "periodo de liquidacion", "periodo liquidacion"];
const GROSS = ["total devengado"];
const TOTAL = ["total"];
const DEDUCTIONS = ["total deducciones", "total a deducir"];
const WITHHOLDING = ["retencion irpf", "retenciones irpf", "irpf", "i r p f"];
const SOCIAL_SECURITY = ["contingencias comunes"];
const NET = ["liquido a percibir"];

/** The fields of a payslip, or the names of the required ones that are missing, in table order. */
export function readPayslip(text: string): Result<Payslip, string[]> {
  const lines = readLines(text);
  const period = readPeriod(findLine(lines, PERIOD));
  const totals = readTotals(lines);
  const withholdingLine = findLine(lines, WITHHOLDING);
  const withholdingCents = withholdingLine?.amounts.at(-1);
  const netCents = findLine(lines, NET)?.amounts.at(-1);

  const missing = [
    period === undefined ? "period" : undefined,
    totals.grossCents === undefined ? "gross" : undefined,
    withholdingCents === undefined ? "withholding" : undefined,
    netCents === undefined ? "net" : undefined,
  ].filter((name) => name !== undefined);
  if (
    missing.length > 0 ||
    period === undefined ||
    totals.grossCents === undefined ||
    withholdingCents === undefined ||
    netCents === undefined
  ) {
    return err(missing);
  }

  const rate = withholdingLine === undefined ? undefined : readRate(withholdingLine.text);
  const socialSecurityCents = findLine(lines, SOCIAL_SECURITY)?.amounts.at(-1);
  return ok({
    period,
    grossCents: totals.grossCents,
    ...(totals.deductionsCents === undefined ? {} : { deductionsCents: totals.deductionsCents }),
    withholdingCents,
    ...(rate === undefined ? {} : { withholdingRate: rate }),
    ...(socialSecurityCents === undefined ? {} : { socialSecurityCents }),
    netCents,
  });
}

function readTotals(lines: readonly Line[]) {
  const developed = findLine(lines, GROSS)?.amounts[0];
  const total = findLine(lines, TOTAL)?.amounts;
  const deducted = findLine(lines, DEDUCTIONS)?.amounts[0];
  return {
    grossCents: developed ?? total?.[0],
    deductionsCents: deducted ?? (total !== undefined && total.length >= 2 ? total[1] : undefined),
  };
}

const DATE = /(\d{2})\/(\d{2})\/(\d{4})/g;

function readPeriod(line: Line | undefined): Payslip["period"] | undefined {
  if (line === undefined) return undefined;
  const dates = [...line.text.matchAll(DATE)].map(([, day = "", month = "", year = ""]) => ({
    day: Number(day),
    month: Number(month),
    iso: `${year}-${month}-${day}`,
  }));
  const [start, end] = dates;
  if (start === undefined || end === undefined) return undefined;
  const valid = ({ day, month }: { day: number; month: number }) =>
    month >= 1 && month <= 12 && day >= 1 && day <= 31;
  if (!valid(start) || !valid(end) || end.iso < start.iso) return undefined;
  return { start: start.iso, end: end.iso };
}
