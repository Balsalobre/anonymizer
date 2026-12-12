import { labelMatcher } from "./label.ts";
import { candidates, compact, type Recognizer, SEPARATOR, wholeValue } from "./recognizer.ts";

const CCC = wholeValue(`\\d(?:${SEPARATOR}?\\d){19}`);
const GROUPED = new RegExp(
  `^\\d{4}${SEPARATOR}\\d{4}${SEPARATOR}(?:\\d{2}${SEPARATOR}\\d{10}|\\d{4}${SEPARATOR}\\d{4}${SEPARATOR}\\d{4})$`,
  "u",
);
const WEIGHTS = [1, 2, 4, 8, 5, 10, 9, 7, 3, 6];

export const CCC_LABELS = [
  "ccc",
  "codigo cuenta cliente",
  "numero de cuenta",
  "nº de cuenta",
  "cuenta",
];

const isLabelled = labelMatcher(...CCC_LABELS);

/** The Spanish account number used before IBAN: the same account, so the same entity type. */
export const ccc: Recognizer = {
  type: "IBAN",
  find: (text, context) =>
    candidates(text, CCC).flatMap(({ start, end, text: value }) => {
      const validated = isValid(compact(value));
      const reported = validated || GROUPED.test(value) || isLabelled(text, start, context);
      return reported ? [{ start, end, validated }] : [];
    }),
};

function isValid(id: string): boolean {
  const bankAndBranch = `00${id.slice(0, 8)}`;
  const account = id.slice(10);
  return id.slice(8, 10) === `${controlDigit(bankAndBranch)}${controlDigit(account)}`;
}

function controlDigit(digits: string): number {
  const sum = WEIGHTS.reduce((total, weight, i) => total + weight * Number(digits[i]), 0);
  const result = 11 - (sum % 11);
  if (result === 10) return 1;
  return result === 11 ? 0 : result;
}
