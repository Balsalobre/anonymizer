import { rowLabelMatcher } from "./label.ts";
import { type Candidate, candidates, type Recognizer, wholeValue } from "./recognizer.ts";

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const DAY_FIRST = wholeValue("(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d{4}|\\d{2})");
const YEAR_FIRST = wholeValue("(\\d{4})-(\\d{2})-(\\d{2})");
const IN_WORDS = wholeValue(`(\\d{1,2}) de (${MONTHS.join("|")}) del? (\\d{4})`);

export const BIRTH_DATE_LABELS = [
  "fecha de nacimiento",
  "fecha nacimiento",
  "f. nacimiento",
  "f. nac",
  "nacido el",
  "nacida el",
  "nacido/a el",
];

/** Forms print the format they ask for right after the label (DET-80). */
const FORMAT_HINT = " (dd/mm/aaaa)";
const isLabelled = rowLabelMatcher(
  ...BIRTH_DATE_LABELS,
  ...BIRTH_DATE_LABELS.map((label) => `${label}${FORMAT_HINT}`),
);

export const birthDate: Recognizer = {
  type: "DATE_OF_BIRTH",
  find: (text, context) => {
    const dates = [
      ...dated(text, DAY_FIRST, ([day = "", , month = "", year = ""]) => [day, month, year]),
      ...dated(text, YEAR_FIRST, ([year = "", month = "", day = ""]) => [day, month, year]),
      ...dated(text, IN_WORDS, ([day = "", month = "", year = ""]) => [
        day,
        String(MONTHS.indexOf(month.toLowerCase()) + 1),
        year,
      ]),
    ];
    return dates.filter(({ start }) => isLabelled(text, start, context));
  },
};

type DateParts = [day: string, month: string, year: string];

function dated(text: string, pattern: RegExp, toParts: (groups: Candidate["groups"]) => DateParts) {
  return candidates(text, pattern).map(({ start, end, groups }) => ({
    start,
    end,
    validated: exists(...toParts(groups)),
  }));
}

/** Without `Date`: the domain has no clock (ADR 0003), and `Date` accepts 31 February anyway. */
function exists(day: string, month: string, year: string): boolean {
  if (year.length !== 4) return false;
  const [d, m, y] = [Number(day), Number(month), Number(year)];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return days !== undefined && d >= 1 && d <= days;
}
