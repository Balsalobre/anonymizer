import { mod } from "./checksum.ts";
import { labelMatcher } from "./label.ts";
import { candidates, compact, type Recognizer, wholeValue } from "./recognizer.ts";

const SPLIT = "[ \\u00A0/-]";
// Plain, 2/8/2 (the split is captured: it alone is reason to report) or 2/10, as payroll software
// prints it, which is a common shape for references too.
const NAF = wholeValue(`\\d{12}|\\d{2}(${SPLIT})\\d{8}${SPLIT}\\d{2}|\\d{2}${SPLIT}\\d{10}`);

export const NAF_LABELS = [
  "naf",
  "nuss",
  "nass",
  "numero de afiliacion",
  "nº afiliacion",
  "seguridad social",
  "seg. social",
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
