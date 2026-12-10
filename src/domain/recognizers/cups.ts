import { CONTROL_LETTERS, mod } from "./checksum.ts";
import { candidates, compact, type Recognizer, SEPARATOR, wholeValue } from "./recognizer.ts";

const CUPS = wholeValue(
  `ES(?:${SEPARATOR}?\\d){16}(?:${SEPARATOR}?[A-Z]){2}(?:${SEPARATOR}?\\d${SEPARATOR}?[A-Z])?`,
);

export const cups: Recognizer = {
  type: "CUPS",
  find: (text) =>
    candidates(text, CUPS).map(({ start, end, text: value }) => ({
      start,
      end,
      validated: isValid(compact(value)),
    })),
};

function isValid(id: string): boolean {
  const remainder = mod(id.slice(2, 18), 529);
  const first = CONTROL_LETTERS.charAt(Math.floor(remainder / 23));
  const second = CONTROL_LETTERS.charAt(remainder % 23);
  return id.slice(18, 20) === first + second;
}
