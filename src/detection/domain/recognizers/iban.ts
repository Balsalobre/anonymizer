import { mod } from "./checksum.ts";
import {
  candidates,
  compact,
  type Match,
  NOT_AFTER_WORD,
  type Recognizer,
  SEPARATOR,
  wholeValue,
} from "./recognizer.ts";

const SPANISH = wholeValue(`ES(?:${SEPARATOR}?\\d){22}`);
/** Bills print the account with some digits as `*` (DET-25): nothing can check it. */
const MASKED = wholeValue(`ES\\d{2}(?:[ \\u00A0]?[\\d*]){20}(?![*])`);
// Upper case only, so no `i` flag. The end is open: `longestValid` looks for it.
const FOREIGN = new RegExp(
  `${NOT_AFTER_WORD}(?!ES)[A-Z]{2}\\d{2}(?:[ \\u00A0]?[A-Z0-9]){11,30}`,
  "gu",
);
const WORD_CHARACTER = /^[\p{L}\p{N}]/u;
const MIN_LENGTH = 15;

export const iban: Recognizer = {
  type: "IBAN",
  find: (text) => [...findSpanish(text), ...findMasked(text), ...findForeign(text)],
};

function findSpanish(text: string): Match[] {
  return candidates(text, SPANISH).map(({ start, end, text: value }) => ({
    start,
    end,
    validated: isValid(compact(value)),
  }));
}

function findMasked(text: string): Match[] {
  return candidates(text, MASKED)
    .filter(({ text: value }) => value.includes("*"))
    .map(({ start, end }) => ({ start, end, validated: false }));
}

/** Never reports invalid ones: too many ordinary codes look like a foreign IBAN. */
function findForeign(text: string): Match[] {
  return candidates(text, FOREIGN).flatMap(({ start, end }) => {
    const validEnd = longestValid(text, start, end);
    return validEnd === undefined ? [] : [{ start, end: validEnd, validated: true }];
  });
}

/** The words after an IBAN also look like part of it, so it tries shorter and shorter ends. */
function longestValid(text: string, start: number, maxEnd: number): number | undefined {
  for (let end = maxEnd; end >= start + MIN_LENGTH; end--) {
    if (WORD_CHARACTER.test(text.slice(end, end + 2))) continue;
    const value = text.slice(start, end);
    if (/[ \u00A0]$/.test(value)) continue;
    const id = compact(value);
    if (id.length >= MIN_LENGTH && isValid(id)) return end;
  }
  return undefined;
}

function isValid(id: string): boolean {
  const rearranged = id.slice(4) + id.slice(0, 4);
  const digits = rearranged.replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  return mod(digits, 97) === 1;
}
