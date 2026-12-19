import { type Payslip, readPayslip } from "./payslip.ts";
import { readTaxReturn, type TaxReturn } from "./tax-return.ts";

/** What analysis needs of a document: its text and the tokens of its entities (ADR 0017). */
export interface AnalyzableDocument {
  readonly name: string;
  /** The class of the report; undefined when the report or the text could not be read. */
  readonly documentClass: string | undefined;
  readonly text: string;
  readonly entities: readonly {
    readonly type: string;
    readonly token?: string;
    readonly start: number;
  }[];
}

export type Status = "used" | "duplicate" | "conflict" | "incomplete" | "ignored" | "unreadable";

export type Outcome = {
  readonly name: string;
  readonly class: string;
  readonly status: Status;
  readonly of?: string;
  readonly missing?: readonly string[];
};

export type Year = {
  readonly year: number;
  readonly source: "tax_return" | "payslips";
  readonly incomeCents: number;
  readonly grossChange?: number;
  readonly payslips?: {
    readonly count: number;
    readonly months: readonly number[];
    readonly grossCents: number;
    readonly withholdingCents: number;
    readonly netCents: number;
    readonly withholdingRate?: number;
  };
  readonly taxReturn?: {
    readonly grossCents: number;
    readonly withholdingsCents: number;
    readonly resultKind: "refund" | "payment";
    readonly resultCents: number;
    readonly taxPaidCents: number;
    readonly effectiveRate?: number;
  };
  readonly comparison?: {
    readonly grossDifferenceCents: number;
    readonly withholdingDifferenceCents: number;
  };
};

export type Taxpayer = {
  readonly subject: string;
  readonly years: readonly Year[];
};

export type Analysis = {
  readonly analysisVersion: 1;
  readonly documents: readonly Outcome[];
  readonly taxpayers: readonly Taxpayer[];
};

interface Used<T> {
  readonly name: string;
  readonly subject: string;
  readonly value: T;
}

/** Reads each document by its class and works out what they say together (spec ANA). */
export function analyze(input: readonly AnalyzableDocument[]): Analysis {
  const documents = [...input].sort((a, b) => compare(a.name, b.name));
  const payslips = new Map<string, Used<Payslip>>();
  const returns = new Map<string, Used<TaxReturn>>();
  const outcomes: Outcome[] = [];

  for (const document of documents) {
    const { name, documentClass } = document;
    const outcome = (status: Status, extra: { of?: string; missing?: string[] } = {}): void => {
      outcomes.push({ name, class: documentClass ?? "unknown", status, ...extra });
    };
    if (documentClass === undefined) outcome("unreadable");
    else if (documentClass === "payslip") {
      const subject = subjectOf(document);
      const read = readPayslip(document.text);
      const missing = [
        ...(subject === undefined ? ["subject"] : []),
        ...(read.ok ? [] : read.error),
      ];
      if (!read.ok || subject === undefined) outcome("incomplete", { missing });
      else {
        const key = `${subject}|${read.value.period.start}|${read.value.period.end}`;
        const first = payslips.get(key);
        if (first === undefined) {
          payslips.set(key, { name, subject, value: read.value });
          outcome("used");
        } else
          outcome(samePayslip(first.value, read.value) ? "duplicate" : "conflict", {
            of: first.name,
          });
      }
    } else if (documentClass === "tax_return") {
      const subject = subjectOf(document);
      const read = readTaxReturn(document.text);
      const missing = [
        ...(subject === undefined ? ["subject"] : []),
        ...(read.ok ? [] : read.error),
      ];
      if (!read.ok || subject === undefined) outcome("incomplete", { missing });
      else {
        const key = `${subject}|${read.value.year}`;
        const first = returns.get(key);
        if (first === undefined) {
          returns.set(key, { name, subject, value: read.value });
          outcome("used");
        } else
          outcome(sameReturn(first.value, read.value) ? "duplicate" : "conflict", {
            of: first.name,
          });
      }
    } else outcome("ignored");
  }

  return { analysisVersion: 1, documents: outcomes, taxpayers: taxpayersOf(payslips, returns) };
}

const subjectOf = ({ entities }: AnalyzableDocument): string | undefined =>
  [...entities]
    .filter(({ type, token }) => type === "NIF" && token !== undefined)
    .sort((a, b) => a.start - b.start)[0]?.token;

const samePayslip = (a: Payslip, b: Payslip): boolean =>
  a.grossCents === b.grossCents &&
  a.withholdingCents === b.withholdingCents &&
  a.netCents === b.netCents;

const sameReturn = (a: TaxReturn, b: TaxReturn): boolean =>
  a.grossCents === b.grossCents &&
  a.withholdingsCents === b.withholdingsCents &&
  a.result.kind === b.result.kind &&
  a.result.cents === b.result.cents;

function taxpayersOf(
  payslips: ReadonlyMap<string, Used<Payslip>>,
  returns: ReadonlyMap<string, Used<TaxReturn>>,
): Taxpayer[] {
  const subjects = new Set(
    [...payslips.values(), ...returns.values()].map(({ subject }) => subject),
  );
  return [...subjects].sort(compare).map((subject) => {
    const slips = [...payslips.values()].filter((used) => used.subject === subject);
    const filed = [...returns.values()].filter((used) => used.subject === subject);
    const years = [
      ...new Set([
        ...slips.map(({ value }) => yearOf(value)),
        ...filed.map(({ value }) => value.year),
      ]),
    ].sort((a, b) => a - b);
    const rows = years.map((year) =>
      yearSummary(
        year,
        slips.map(({ value }) => value).filter((value) => yearOf(value) === year),
        filed.find(({ value }) => value.year === year)?.value,
      ),
    );
    return { subject, years: rows.map((row, i) => withChange(row, rows[i - 1])) };
  });
}

const yearOf = ({ period }: Payslip): number => Number(period.end.slice(0, 4));

function yearSummary(year: number, slips: readonly Payslip[], filed: TaxReturn | undefined): Year {
  const sum = (pick: (slip: Payslip) => number) =>
    slips.reduce((total, slip) => total + pick(slip), 0);
  const payslips =
    slips.length === 0
      ? undefined
      : {
          count: slips.length,
          months: [...new Set(slips.map(({ period }) => Number(period.end.slice(5, 7))))].sort(
            (a, b) => a - b,
          ),
          grossCents: sum((slip) => slip.grossCents),
          withholdingCents: sum((slip) => slip.withholdingCents),
          netCents: sum((slip) => slip.netCents),
        };
  const withholdingRate = payslips && ratio(payslips.withholdingCents, payslips.grossCents);
  const taxPaidCents =
    filed &&
    filed.withholdingsCents + (filed.result.kind === "payment" ? 1 : -1) * filed.result.cents;
  const effectiveRate =
    filed && taxPaidCents !== undefined ? ratio(taxPaidCents, filed.grossCents) : undefined;

  return {
    year,
    source: filed ? "tax_return" : "payslips",
    incomeCents: filed ? filed.grossCents : (payslips?.grossCents ?? 0),
    ...(payslips
      ? { payslips: { ...payslips, ...(withholdingRate === undefined ? {} : { withholdingRate }) } }
      : {}),
    ...(filed && taxPaidCents !== undefined
      ? {
          taxReturn: {
            grossCents: filed.grossCents,
            withholdingsCents: filed.withholdingsCents,
            resultKind: filed.result.kind,
            resultCents: filed.result.cents,
            taxPaidCents,
            ...(effectiveRate === undefined ? {} : { effectiveRate }),
          },
        }
      : {}),
    ...(filed && payslips
      ? {
          comparison: {
            grossDifferenceCents: filed.grossCents - payslips.grossCents,
            withholdingDifferenceCents: filed.withholdingsCents - payslips.withholdingCents,
          },
        }
      : {}),
  };
}

function withChange(row: Year, previous: Year | undefined): Year {
  if (previous === undefined || previous.source !== row.source) return row;
  const change = ratio(row.incomeCents - previous.incomeCents, previous.incomeCents);
  return change === undefined ? row : { ...row, grossChange: change };
}

/** `part` over `whole` in hundredths of a per cent, rounded; undefined if `whole` is not above 0. */
function ratio(part: number, whole: number): number | undefined {
  return whole > 0 ? Math.round((part * 10000) / whole) : undefined;
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
