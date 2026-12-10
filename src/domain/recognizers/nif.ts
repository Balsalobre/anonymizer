import { CONTROL_LETTERS, mod } from "./checksum.ts";
import {
  candidates,
  compact,
  type Match,
  NOT_AFTER_WORD_OR_VAT,
  type Recognizer,
  SEPARATOR,
  wholeValue,
} from "./recognizer.ts";

const NIF = wholeValue(
  `(?:\\d{8}|\\d{2}\\.\\d{3}\\.\\d{3}|[KLM]${SEPARATOR}?\\d{7})(${SEPARATOR}?)[A-Z]`,
  NOT_AFTER_WORD_OR_VAT,
);
const NIE = wholeValue(`[XYZ]${SEPARATOR}?\\d{7}(${SEPARATOR}?)[A-Z]`, NOT_AFTER_WORD_OR_VAT);

export const nif: Recognizer = {
  type: "NIF",
  find: (text) => find(text, NIF, (number) => number.replace(/^[KLM]/, "")),
};

export const nie: Recognizer = {
  type: "NIE",
  find: (text) =>
    find(text, NIE, (number) => `${"XYZ".indexOf(number.charAt(0))}${number.slice(1)}`),
};

function find(text: string, pattern: RegExp, toDigits: (number: string) => string): Match[] {
  return candidates(text, pattern).flatMap(({ start, end, text: value, groups: [separator] }) => {
    const id = compact(value);
    const validated = CONTROL_LETTERS[mod(toDigits(id.slice(0, -1)), 23)] === id.at(-1);
    // "12345678 a pagar": after a space, a letter that does not match is just the next word.
    if (!validated && (separator === " " || separator === "\u00A0")) return [];
    return [{ start, end, validated }];
  });
}
