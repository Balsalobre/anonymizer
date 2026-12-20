import { labelMatcher } from "./label.ts";
import { candidates, type Recognizer, wholeValue } from "./recognizer.ts";

const POSTCODE = wholeValue("\\d{5}");

export const POSTCODE_LABELS = ["c.p", "cp", "codigo postal", "cod. postal"];

const isLabelled = labelMatcher(...POSTCODE_LABELS);

/** A town right after the five digits, in the same cell: `28046 Madrid`, `08950, Esplugues` (DET-82). */
const BEFORE_TOWN = /^(?:,?[ \u00A0]|[ \u00A0]?-[ \u00A0]?)\p{Lu}\p{Ll}/u;

export const postcode: Recognizer = {
  type: "POSTCODE",
  find: (text, context) =>
    candidates(text, POSTCODE)
      .map(({ start, end, text: value }) => {
        const province = Number(value.slice(0, 2));
        return { start, end, validated: province >= 1 && province <= 52 };
      })
      .filter(
        ({ start, end, validated }) =>
          isLabelled(text, start, context) || (validated && BEFORE_TOWN.test(text.slice(end))),
      ),
};
