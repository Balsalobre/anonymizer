import { err, ok, type Result } from "../../shared/result.ts";
import { findLine, readLines } from "./lines.ts";

/** What a tax return says, in cents (spec ANA). */
export interface TaxReturn {
  readonly year: number;
  readonly grossCents: number;
  readonly socialSecurityCents?: number;
  readonly netIncomeCents?: number;
  readonly withholdingsCents: number;
  /** The amount without its sign: what comes back, or what is still to pay. */
  readonly result: { readonly kind: "refund" | "payment"; readonly cents: number };
}

const TITLE = ["declaracion de la renta"];
const GROSS = ["retribuciones dinerarias"];
const SOCIAL_SECURITY = ["cotizaciones a la seguridad social"];
const NET_INCOME = ["rendimiento neto"];
const WITHHOLDINGS = ["retenciones por rendimientos del trabajo"];
const REFUND = ["resultado a devolver"];
const PAYMENT = ["resultado a ingresar"];

/** The fields of a tax return, or the names of the required ones that are missing. */
export function readTaxReturn(text: string): Result<TaxReturn, string[]> {
  const lines = readLines(text);
  const year = /\b(20\d{2})\b/.exec(findLine(lines, TITLE)?.text ?? "")?.[1];
  const grossCents = findLine(lines, GROSS)?.amounts.at(-1);
  const withholdingsCents = findLine(lines, WITHHOLDINGS)?.amounts.at(-1);
  const refund = findLine(lines, REFUND)?.amounts.at(-1);
  const payment = findLine(lines, PAYMENT)?.amounts.at(-1);
  const result =
    refund !== undefined
      ? { kind: "refund" as const, cents: Math.abs(refund) }
      : payment === undefined
        ? undefined
        : { kind: "payment" as const, cents: Math.abs(payment) };

  const missing = [
    year === undefined ? "year" : undefined,
    grossCents === undefined ? "gross" : undefined,
    withholdingsCents === undefined ? "withholdings" : undefined,
    result === undefined ? "result" : undefined,
  ].filter((name) => name !== undefined);
  if (
    year === undefined ||
    grossCents === undefined ||
    withholdingsCents === undefined ||
    result === undefined
  ) {
    return err(missing);
  }

  const socialSecurityCents = findLine(lines, SOCIAL_SECURITY)?.amounts.at(-1);
  const netIncomeCents = findLine(lines, NET_INCOME)?.amounts.at(-1);
  return ok({
    year: Number(year),
    grossCents,
    ...(socialSecurityCents === undefined ? {} : { socialSecurityCents }),
    ...(netIncomeCents === undefined ? {} : { netIncomeCents }),
    withholdingsCents,
    result,
  });
}
