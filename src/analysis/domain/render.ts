import type { Analysis, Taxpayer, Year } from "./analyze.ts";

/** The analysis for people: a table per taxpayer, amounts as `2345.67`, rates as `15.00 %`. */
export function renderMarkdown({ documents, taxpayers }: Analysis): string {
  const lines = ["# Analysis", ""];
  if (taxpayers.length === 0) lines.push("No taxpayer: no document gave figures.", "");
  for (const taxpayer of taxpayers) lines.push(...taxpayerSection(taxpayer));
  lines.push(
    "## Documents",
    "",
    "| Document | Class | Status | Note |",
    "| --- | --- | --- | --- |",
  );
  for (const { name, class: kind, status, of, missing } of documents) {
    const note =
      of !== undefined ? `same period as ${of}` : missing ? `missing: ${missing.join(", ")}` : "";
    lines.push(`| ${name} | ${kind} | ${status} | ${note} |`);
  }
  return `${lines.join("\n")}\n`;
}

function taxpayerSection({ subject, years }: Taxpayer): string[] {
  const rows = years.map(yearRow);
  return [
    `## ${subject}`,
    "",
    "| Year | Income | Source | Change | Payslips | Withheld by payslips | Withheld rate | Return withholdings | Result | Tax paid | Effective rate | Return minus payslips (income) | Return minus payslips (withholdings) |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ];
}

function yearRow({
  year,
  source,
  incomeCents,
  grossChange,
  payslips,
  taxReturn,
  comparison,
}: Year): string {
  const result = taxReturn
    ? `${taxReturn.resultKind === "refund" ? "refund" : "payment"} ${euros(taxReturn.resultCents)}`
    : "";
  return `| ${[
    year,
    euros(incomeCents),
    source === "tax_return" ? "tax return" : "payslips",
    grossChange === undefined ? "" : signedRate(grossChange),
    payslips ? `${payslips.count} (months ${payslips.months.join(", ")})` : "",
    payslips ? euros(payslips.withholdingCents) : "",
    rate(payslips?.withholdingRate),
    taxReturn ? euros(taxReturn.withholdingsCents) : "",
    result,
    taxReturn ? euros(taxReturn.taxPaidCents) : "",
    rate(taxReturn?.effectiveRate),
    comparison ? euros(comparison.grossDifferenceCents) : "",
    comparison ? euros(comparison.withholdingDifferenceCents) : "",
  ].join(" | ")} |`;
}

/** Cents as euros with two decimals: `281480` is `2814.80`. */
export function euros(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

const rate = (hundredths: number | undefined): string =>
  hundredths === undefined ? "" : `${euros(hundredths)} %`;

const signedRate = (hundredths: number): string =>
  `${hundredths > 0 ? "+" : ""}${euros(hundredths)} %`;
