import { mod } from "./checksum.ts";
import { labelMatcher } from "./label.ts";
import { candidates, compact, type Recognizer, wholeValue } from "./recognizer.ts";

const SPLIT = "[ \\u00A0/-]";
const NAF = wholeValue(`\\d{12}|\\d{2}(${SPLIT})\\d{8}${SPLIT}\\d{2}`);

export const NAF_LABELS = [
  "naf",
  "nuss",
  "numero de afiliacion",
  "nº afiliacion",
  "seguridad social",
  "s.s",
];

const isLabelled = labelMatcher(...NAF_LABELS);

export const naf: Recognizer = {
  type: "NAF",
  find: (text, context) =>
    candidates(text, NAF).flatMap(({ start, end, text: value, groups: [split] }) => {
      const validated = isValid(compact(value));
      const reported = validated || split !== "" || isLabelled(text, start, context);
      return reported ? [{ start, end, validated }] : [];
    }),
};

function isValid(id: string): boolean {
  const province = id.slice(0, 2);
  // Below 10,000,000, the 8-digit number loses its leading zero.
  const number = id.slice(2, 10).replace(/^0/, "");
  return mod(province + number, 97) === Number(id.slice(10));
}
