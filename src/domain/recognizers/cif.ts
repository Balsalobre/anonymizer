import {
  candidates,
  compact,
  NOT_AFTER_WORD_OR_VAT,
  type Recognizer,
  SEPARATOR,
  wholeValue,
} from "./recognizer.ts";

const CIF = wholeValue(
  `[ABCDEFGHJNPQRSUVW]${SEPARATOR}?\\d{7}${SEPARATOR}?[0-9A-J]`,
  NOT_AFTER_WORD_OR_VAT,
);

export const cif: Recognizer = {
  type: "CIF",
  find: (text) =>
    candidates(text, CIF).map(({ start, end, text: value }) => ({
      start,
      end,
      validated: isValid(compact(value)),
    })),
};

function isValid(id: string): boolean {
  const organization = id.charAt(0);
  const control = id.charAt(8);
  const digit = controlDigit(id.slice(1, 8));
  const letterMatches = control === "JABCDEFGHI".charAt(digit);
  const digitMatches = control === String(digit);
  if ("NPQRSW".includes(organization)) return letterMatches;
  if ("ABEH".includes(organization)) return digitMatches;
  return letterMatches || digitMatches;
}

/** Luhn-style: the 1st, 3rd, 5th and 7th digits are doubled and their digits added. */
function controlDigit(digits: string): number {
  let sum = 0;
  [...digits].forEach((character, index) => {
    const value = Number(character) * (index % 2 === 0 ? 2 : 1);
    sum += Math.floor(value / 10) + (value % 10);
  });
  return (10 - (sum % 10)) % 10;
}
