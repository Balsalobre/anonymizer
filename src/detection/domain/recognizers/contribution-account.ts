import { mod } from "./checksum.ts";
import { labelMatcher } from "./label.ts";
import { candidates, compact, type Recognizer, wholeValue } from "./recognizer.ts";

// The employer's number in the Social Security (código cuenta de cotización): province (2 digits),
// number (7) and control (2). Eleven digits are too common a shape, so it needs a label (spec DET).

const SPLIT = "[ \\u00A0/-]";
const CONTRIBUTION_ACCOUNT = wholeValue(
  `\\d{11}|\\d{2}${SPLIT}\\d{7}${SPLIT}\\d{2}|\\d{2}${SPLIT}\\d{9}`,
);

export const CONTRIBUTION_ACCOUNT_LABELS = [
  // The official payslip model. Eleven digits only: after it, 20 digits are a bank account (DET-38).
  "ccc",
  "codigo cuenta cotizacion",
  "codigo cuenta de cotizacion",
  "cod. cuenta cotizacion",
  "cuenta de cotizacion",
  "cuenta cotizacion",
];

const isLabelled = labelMatcher(...CONTRIBUTION_ACCOUNT_LABELS);

export const contributionAccount: Recognizer = {
  type: "CONTRIBUTION_ACCOUNT",
  find: (text, context) =>
    candidates(text, CONTRIBUTION_ACCOUNT)
      .filter(({ start }) => isLabelled(text, start, context))
      .map(({ start, end, text: value }) => ({ start, end, validated: isValid(compact(value)) })),
};

/** The control is the province and the number, read as one 9-digit number, mod 97. */
function isValid(id: string): boolean {
  return mod(id.slice(0, 9), 97) === Number(id.slice(9));
}
