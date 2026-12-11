import { candidates, type Recognizer, wholeValue } from "./recognizer.ts";

const GROUPING = "[ \\u00A0.-]";
const NATIONAL = `(?:(?:\\+|00)34${GROUPING}?)?[6-9](?:${GROUPING}?\\d){8}`;
const INTERNATIONAL = `\\+[1-9](?:${GROUPING}?\\d){7,14}`;
const PHONE = wholeValue(`${NATIONAL}|${INTERNATIONAL}`);
const AMOUNT = /^(?:[.,]\d|[ \u00A0]*(?:€|EUR(?![\p{L}\p{N}])))/iu;

export const phone: Recognizer = {
  type: "PHONE",
  find: (text) =>
    candidates(text, PHONE)
      .filter(({ end }) => !AMOUNT.test(text.slice(end, end + 10)))
      .map(({ start, end }) => ({ start, end, validated: true })),
};
