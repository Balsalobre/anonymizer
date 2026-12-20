import { STREET_KINDS } from "./place.ts";
import { candidates, NOT_AFTER_WORD, NOT_BEFORE_WORD, type Recognizer } from "./recognizer.ts";

// The whole name of a hospital, clinic or university with no label (spec DET-85, DET-86): the
// model often stops at `Hospital Universitario` or finds only `Peset` in `Hospital Dr. Peset`.
// Nothing can check a name, so it is never validated.

/** The word a name of an institution starts with. */
const HEADS = [
  "Hospital",
  "Clínica",
  "Clinica",
  "Clínic",
  "Complejo",
  "Complexo",
  "Centro",
  "Universidad",
  "Instituto",
  "Fundación",
  "Consorcio",
  "Sanatorio",
  "Policlínica",
  "Ambulatorio",
  "Facultad",
];

/** Words after which the name has ended: the street, a label, a part of the hospital. */
const STOPS = [
  // `Camino`, `Vía` and `Ronda` also end names: `Hospital Virgen del Camino`.
  ...STREET_KINDS.filter((kind) => !["Camino", "Vía", "Ronda"].includes(kind)),
  "P[oº]\\.?",
  "E-?mail",
  "Email",
  "Correo",
  "Tel\\.?",
  "Tfno\\.?",
  "Teléfono",
  "Telf\\.?",
  "Fax",
  "España",
  "Spain",
  "Servicio",
  "Servei",
  "Unidad",
  "Sección",
  "Departamento",
  "Área",
  "Consulta",
  "Planta",
];

/** A word of the name: `Peset`, `d´Hebrón`, `Xeral-Cíes`, `II`, a title `Dr.` or an initial `C.`. */
const WORD = `(?!(?:${STOPS.join("|")})(?:(?<=[./])|(?![\\p{L}\\p{N}])))(?:(?:Dr|Dra|Prof|Sr|Sra|Sta|Sto|Hno|Hna)\\.|\\p{Lu}\\.(?=[ \\u00A0]\\p{Lu})|(?:[dl][´'’])?\\p{Lu}[\\p{L}´'’-]*(?<![-´'’]))`;
const JOINER = "(?:de|del|la|las|los|el|y|i|d[´'’]|l[´'’])";
/** A name in quotes after it: `Hospital Militar "Dr. Alejandro Dávila"`, `«Gómez Ulla»`. */
const QUOTED = `(?:[ \\u00A0]["“«][^"”»\\n]{2,60}["”»])?`;

const INSTITUTION = new RegExp(
  `${NOT_AFTER_WORD}(?:${HEADS.join("|")})(?:[ \\u00A0](?:${JOINER}[ \\u00A0])*${WORD}){1,9}${QUOTED}${NOT_BEFORE_WORD}`,
  "gu",
);

const fold = (word: string): string => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Words that say what kind of place it is, not which one: `Hospital General Universitario`. */
const GENERIC = new Set(
  [
    ...HEADS,
    "universitario",
    "universitaria",
    "universitari",
    "general",
    "clinico",
    "hospitalario",
    "hospitalaria",
    "mental",
    "urgencias",
    "dolor",
    "asistencial",
    "comarcal",
    "provincial",
    "regional",
    "nacional",
    "central",
    "militar",
    "pediatrico",
    "materno",
    "infantil",
    "salud",
    "medico",
    "medica",
    "sanitario",
    "atencion",
    "primaria",
    "especialidades",
    "investigacion",
    "dia",
    "de",
    "del",
    "la",
    "las",
    "los",
    "el",
    "y",
    "i",
    "dr",
    "dra",
    "prof",
    "sr",
    "sra",
  ].map(fold),
);

/** Some word must name the place: `Centro de Salud` alone is no one's. */
const namesOne = (text: string): boolean =>
  [...text.matchAll(/[\p{L}\p{N}]+/gu)].some(([word]) => !GENERIC.has(fold(word)));

export const institution: Recognizer = {
  type: "ORGANIZATION",
  find: (text) =>
    candidates(text, INSTITUTION)
      .filter((candidate) => namesOne(candidate.text))
      .map(({ start, end }) => ({ start, end, validated: false })),
};
