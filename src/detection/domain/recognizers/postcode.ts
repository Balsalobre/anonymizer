import { labelMatcher } from "./label.ts";
import { candidates, type Recognizer, wholeValue } from "./recognizer.ts";

const POSTCODE = wholeValue("\\d{5}");

const isLabelled = labelMatcher("c.p", "cp", "codigo postal", "cod. postal");

export const postcode: Recognizer = {
  type: "POSTCODE",
  find: (text, context) =>
    candidates(text, POSTCODE)
      .filter(({ start }) => isLabelled(text, start, context))
      .map(({ start, end, text: value }) => {
        const province = Number(value.slice(0, 2));
        return { start, end, validated: province >= 1 && province <= 52 };
      }),
};
