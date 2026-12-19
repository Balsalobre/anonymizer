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
const END_OF_CELL = "[ \\t\\u00A0]*(?:\\r?\\n|$)|[ \\t\\u00A0]{2,}|\\t";
/**
 * The end of the value. A dot after a space (`27 .`, DET-73) or a comma (`Villaejemplo,`, DET-77) at
 * the very end is left out.
 */
const END = `(?=(?:[ \\u00A0]*,|[ \\u00A0]+\\.)?(?:${END_OF_CELL}))`;
/** Words joined by `join`, from one up to `most`, and then the end of the value. */
const words = (word: string, most: number, join: string, end: string): RegExp =>
  new RegExp(`${NOT_AFTER_WORD}${word}(?:(?:${join})${word}){0,${most - 1}}${end}`, "gu");

/**
 * A word of letters, which may hold dots, hyphens and apostrophes: `Mª`, `S.L.`, `O'NEILL`.
 * A dot after a space at the very end is left out (`Rosario .`, DET-75).
 */
const NAME = words("\\p{L}[\\p{L}.'’-]*", 6, ",[ \\u00A0]?|[ \\u00A0]", END);
/**
 * A word of letters and digits, which may also hold slashes and `#`: `C/`, `3º`, `Izda.`, `#114-33`.
 * Words are joined by a space, a comma with or without spaces (`serna ,43`) or a dash between
 * spaces (`22 - 1ª`).
 */
const ADDRESS = words(
  "[\\p{L}\\p{N}#][\\p{L}\\p{N}./'’#-]*",
  12,
  "[ \\u00A0]?,[ \\u00A0]?|[ \\u00A0][-–][ \\u00A0]|[ \\u00A0]",
  END,
);

const PERSON_LABELS = [
  "trabajador",
  "trabajadora",
  "trabajador/a",
  "empleado",
  "empleada",
  "nombre y apellidos",
  "apellidos y nombre",
  // Forms split the name in two fields; tax forms ask for a person or a company (DET-75, DET-76).
  "nombre",
  "apellidos",
  "apellidos y nombre o razon social",
  "apellidos y nombre, denominacion o razon social",
  "titular",
  // Bills and contracts name the holder this way (DET-78).
  "titular del contrato",
  "contribuyente",
  "declarante",
];

const ORGANIZATION_LABELS = [
  "empresa",
  "razon social",
  "nombre o razon social",
  "denominacion o razon social",
  // The SEPE contract models (DET-79).
  "nombre o razon social de la empresa",
  "entidad",
  "pagador",
];

const ADDRESS_LABELS = [
  "domicilio",
  "domicilio fiscal",
  "domicilio habitual",
  // The SEPE contract models (DET-79).
  "domicilio social",
  "municipio del domicilio",
  "direccion",
  "direccion postal",
  // Electricity and gas bills (DET-77).
  "direccion de suministro",
  "direccion suministro",
  // A town is an address too: payroll software prints it with its postcode (`28013-MADRID`).
  "poblacion",
  "localidad",
  "municipio",
  // Town and province in one field (DET-74).
  "poblacion/provincia",
  "localidad/provincia",
  "municipio/provincia",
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

/**
 * A longer heading starts with a shorter label: `NOMBRE O RAZÓN SOCIAL DE LA EMPRESA` with `nombre`,
 * `DOMICILIO SOCIAL` with `domicilio`. If the cell, from its start to the end of the value, is a
 * label, the value is the rest of that heading (DET-79).
 */
const isRestOfLongerLabel = (text: string, start: number, found: string) => {
  const before = text.slice(0, start);
  const cellStart = Math.max(
    before.lastIndexOf("\n"),
    before.lastIndexOf("\t"),
    before.lastIndexOf("  "),
  );
  return isAnyLabel(text.slice(cellStart + 1, start + found.length));
};

/**
 * `Nombre del pagador`: a value in lower case, after nothing but one space from a label, is the rest
 * of a heading (DET-75). After `:`, a line break or a gap between cells it is still a name.
 */
const isRestOfHeading = (text: string, start: number, found: string) =>
  /^\p{Ll}/u.test(found) && /\p{L}[ \u00A0]$/u.test(text.slice(Math.max(0, start - 2), start));

// `trabajador`, `empresa`, `domicilio` are ordinary words too (`Aportación del trabajador`, `Datos
// del domicilio fiscal`): a form puts its labels first in their line or cell.
function labelledValue(
  type: EntityType,
  labels: readonly string[],
  value: RegExp,
  isNoValue: (text: string, start: number, found: string) => boolean = () => false,
): Recognizer {
  const isLabelled = cellLabelMatcher(...labels);
  return {
    type,
    find: (text, context) =>
      candidates(text, value)
        .filter(
          ({ start, text: found }) =>
            isLabelled(text, start, context) &&
            HAS_LETTER.test(found) &&
            !isNotAValue(found) &&
            !isRestOfLongerLabel(text, start, found) &&
            !isNoValue(text, start, found),
        )
        .map(({ start, end }) => ({ start, end, validated: false })),
  };
}

export const labelledPerson = labelledValue("PERSON", PERSON_LABELS, NAME, isRestOfHeading);

export const labelledOrganization = labelledValue(
  "ORGANIZATION",
  ORGANIZATION_LABELS,
  NAME,
  isRestOfHeading,
);

export const labelledAddress = labelledValue("ADDRESS", ADDRESS_LABELS, ADDRESS);
