import type { EntityType } from "../../../shared/entity-type.ts";
import { BIRTH_DATE_LABELS } from "./birth-date.ts";
import { CCC_LABELS } from "./ccc.ts";
import { isLabel, labelMatcher } from "./label.ts";
import { NAF_LABELS } from "./naf.ts";
import { POSTCODE_LABELS } from "./postcode.ts";
import { candidates, NOT_AFTER_WORD, type Recognizer } from "./recognizer.ts";

/** A word of letters, which may hold dots, hyphens and apostrophes: `Mª`, `S.L.`, `O'NEILL`. */
const WORD = "\\p{L}[\\p{L}.'’-]*";
/** One to six words, joined by one space or a comma. */
const WORDS = `${WORD}(?:(?:,[ \\u00A0]?|[ \\u00A0])${WORD}){0,5}`;
/** The value ends with its line or its cell: two spaces in a row are a gap between cells. */
const END = "(?=[ \\t\\u00A0]*(?:\\r?\\n|$)|[ \\t\\u00A0]{2,}|\\t)";
const NAME = new RegExp(`${NOT_AFTER_WORD}${WORDS}${END}`, "gu");

const PERSON_LABELS = [
  "trabajador",
  "trabajadora",
  "trabajador/a",
  "empleado",
  "empleada",
  "nombre y apellidos",
  "apellidos y nombre",
  "titular",
  "contribuyente",
  "declarante",
];

const ORGANIZATION_LABELS = ["empresa", "razon social", "entidad", "pagador"];

/**
 * In a column of labels, the cell below `Empresa` is the next label (`CIF`), and in a row of them
 * the cell after `Pagador` is `NIF del pagador`: a value that is a label, or that starts with the
 * name of a type, is never taken.
 */
const isAnyLabel = isLabel(
  ...PERSON_LABELS,
  ...ORGANIZATION_LABELS,
  ...POSTCODE_LABELS,
  ...BIRTH_DATE_LABELS,
  ...CCC_LABELS,
  ...NAF_LABELS,
);
const TYPE_NAME = /^(?:nif|nie|cif|iban|ccc|naf|nuss|cups)(?![\p{L}\p{N}])/iu;
const isNotAName = (value: string) => isAnyLabel(value) || TYPE_NAME.test(value);

function labelledName(type: EntityType, labels: readonly string[]): Recognizer {
  const isLabelled = labelMatcher(...labels);
  return {
    type,
    // A form says where the name is, but nothing can check it: it is never validated.
    find: (text, context) =>
      candidates(text, NAME)
        .filter(({ start, text: value }) => isLabelled(text, start, context) && !isNotAName(value))
        .map(({ start, end }) => ({ start, end, validated: false })),
  };
}

export const labelledPerson = labelledName("PERSON", PERSON_LABELS);

export const labelledOrganization = labelledName("ORGANIZATION", ORGANIZATION_LABELS);
