import type { EntityType } from "../../../shared/entity-type.ts";
import { BIRTH_DATE_LABELS } from "./birth-date.ts";
import { CCC_LABELS } from "./ccc.ts";
import { CONTRIBUTION_ACCOUNT_LABELS } from "./contribution-account.ts";
import { cellLabelMatcher, isLabel } from "./label.ts";
import { NAF_LABELS } from "./naf.ts";
import { POSTCODE_LABELS } from "./postcode.ts";
import { candidates, NOT_AFTER_WORD, type Recognizer } from "./recognizer.ts";

// Values that only a label tells apart: names, organizations and addresses (spec DET). The value is
// the rest of the line or of the cell, and nothing can check it, so it is never validated.

/** The value ends with its line or its cell: two spaces in a row are a gap between cells. */
const END = "(?=[ \\t\\u00A0]*(?:\\r?\\n|$)|[ \\t\\u00A0]{2,}|\\t)";
/** Words joined by one space or a comma, from one up to `most`. */
const words = (word: string, most: number): RegExp =>
  new RegExp(
    `${NOT_AFTER_WORD}${word}(?:(?:,[ \\u00A0]?|[ \\u00A0])${word}){0,${most - 1}}${END}`,
    "gu",
  );

/** A word of letters, which may hold dots, hyphens and apostrophes: `Mª`, `S.L.`, `O'NEILL`. */
const NAME = words("\\p{L}[\\p{L}.'’-]*", 6);
/** A word of letters and digits, which may also hold slashes: `C/`, `3º`, `Izda.`, `28013`. */
const ADDRESS = words("[\\p{L}\\p{N}][\\p{L}\\p{N}./'’-]*", 12);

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

const ADDRESS_LABELS = [
  "domicilio",
  "domicilio fiscal",
  "domicilio habitual",
  "direccion",
  "direccion postal",
  // A town is an address too: payroll software prints it with its postcode (`28013-MADRID`).
  "poblacion",
  "localidad",
  "municipio",
];

/**
 * In a column of labels, the cell below `Empresa` is the next label (`CIF`), and in a row of them
 * the cell after `Pagador` is `NIF del pagador`: a value that is a label, or that starts with the
 * name of a type, is never taken.
 */
const isAnyLabel = isLabel(
  ...PERSON_LABELS,
  ...ORGANIZATION_LABELS,
  ...ADDRESS_LABELS,
  ...POSTCODE_LABELS,
  ...BIRTH_DATE_LABELS,
  ...CCC_LABELS,
  ...NAF_LABELS,
  ...CONTRIBUTION_ACCOUNT_LABELS,
);
const TYPE_NAME = /^(?:nif|nie|cif|iban|ccc|naf|nuss|cups)(?![\p{L}\p{N}])/iu;
const isNotAValue = (value: string) => isAnyLabel(value) || TYPE_NAME.test(value);

const HAS_LETTER = /\p{L}/u;

// `trabajador`, `empresa`, `domicilio` are ordinary words too (`Aportación del trabajador`, `Datos
// del domicilio fiscal`): a form puts its labels first in their line or cell.
function labelledValue(type: EntityType, labels: readonly string[], value: RegExp): Recognizer {
  const isLabelled = cellLabelMatcher(...labels);
  return {
    type,
    find: (text, context) =>
      candidates(text, value)
        .filter(
          ({ start, text: found }) =>
            isLabelled(text, start, context) && HAS_LETTER.test(found) && !isNotAValue(found),
        )
        .map(({ start, end }) => ({ start, end, validated: false })),
  };
}

export const labelledPerson = labelledValue("PERSON", PERSON_LABELS, NAME);

export const labelledOrganization = labelledValue("ORGANIZATION", ORGANIZATION_LABELS, NAME);

export const labelledAddress = labelledValue("ADDRESS", ADDRESS_LABELS, ADDRESS);
