import type { Match, Recognizer } from "./recognizer.ts";
import { NOT_AFTER_WORD } from "./recognizer.ts";

// A name that the words around it give away, with no label (spec DET-87, DET-88): the model reads
// names it has seen, and an uncommon one in a letter or a bank movement goes unread. Nothing can
// check a name, so it is never validated.

/** A capitalized word: `García`, `O'Neil`, `Mª`, `GARCIA`. */
const WORD = "\\p{Lu}[\\p{L}.'’-]*";
const JOINER = "(?:de|del|la|las|los|y|van|von)";
const SPACE = "[ \\u00A0]";
/** From `least` up to `most` capitalized words, with small words between them. */
const name = (least: number, most: number) =>
  `${WORD}(?:${SPACE}(?:${JOINER}${SPACE})*${WORD}){${least - 1},${most - 1}}`;

/** A title before a name is not part of it. */
const TITLE = `(?:(?:Sr|Sra|Srta|Dra?|Dña|Don|Doña|Dr)\\.?${SPACE})`;
/** Words that follow a greeting and are not a name: `Estimados Señores`. */
const NOT_A_NAME =
  /^(?:se[nñ]or(?:es|a|as|ita)?|sres?|sras?|cliente|clientes|usuario|usuaria|todos|todas|equipo|compa[nñ]eros|amigos|colegas|vecinos)$/iu;

const ENDS_LINE = `(?=[ \\u00A0]*[:,]?[ \\u00A0]*(?:\\r?\\n|$))`;
/** The end of a cell in a table: two spaces in a row, a tab or the end of the line. */
const ENDS_CELL = `(?=[ \\u00A0]*(?:\\r?\\n|$)|[ \\u00A0]{2,}|\\t)`;

const GREETING = "(?:Estimad[oa]s?|Querid[oa]s?|Apreciad[oa]s?|Distinguid[oa]s?)";
const CLOSING =
  "(?:Un(?:[ \\u00A0]cordial)?[ \\u00A0]saludo|Saludos(?:[ \\u00A0]cordiales)?|Atentamente|Cordialmente|Reciba[ \\u00A0]un[ \\u00A0]cordial[ \\u00A0]saludo|Muchas[ \\u00A0]gracias|Gracias)";
const MOVEMENT = "(?:Transferencia(?:[ \\u00A0](?:recibida|emitida|inmediata))?|Bizum|Pago)";
const ID_AFTER = "(?:NIF|NIE|DNI|pasaporte)";

/** Each pattern has one capturing group: the name. */
const PERSON_PATTERNS: readonly RegExp[] = [
  // `Estimada Ficticia Ejemplar:`
  new RegExp(`${NOT_AFTER_WORD}${GREETING}${SPACE}(?:${TITLE})?(${name(1, 5)})${ENDS_LINE}`, "gu"),
  // The signature: a name alone in the line after `Un saludo,`.
  new RegExp(
    `(?<![\\p{L}\\p{N}])${CLOSING}[ \\u00A0]*[,.]?[ \\u00A0]*\\r?\\n(?:[ \\u00A0]*\\r?\\n)*[ \\u00A0]*(?:${TITLE})?(${name(2, 5)})${ENDS_LINE}`,
    "gu",
  ),
  // `Transferencia de Ficticio Vendedor Ejemplar`, `Bizum a Ana María López`.
  new RegExp(
    `${NOT_AFTER_WORD}${MOVEMENT}${SPACE}(?:de|a|a${SPACE}favor${SPACE}de)${SPACE}(?:${TITLE})?(${name(2, 5)})${ENDS_CELL}`,
    "gu",
  ),
  // `Persona Ficticia Ejemplar, con NIF 99995627E`
  new RegExp(
    `${NOT_AFTER_WORD}(?:${TITLE})?(${name(2, 5)})(?=,${SPACE}con${SPACE}${ID_AFTER}(?![\\p{L}\\p{N}]))`,
    "gu",
  ),
];

/**
 * `Nómina Empresa Ficticia, S.L.`: the payer of a payroll in a bank movement. Only with a legal form:
 * `Nómina Lucía Ficticia` is a person's payslip (a file name), not a payer.
 */
const ORGANIZATION_PATTERNS: readonly RegExp[] = [
  new RegExp(
    `${NOT_AFTER_WORD}N[oó]mina${SPACE}(?:de${SPACE})?(${name(1, 6)},?${SPACE}S\\.?[AL]\\.?(?:U\\.?)?)${ENDS_CELL}`,
    "gu",
  ),
];

function groupMatches(text: string, patterns: readonly RegExp[]): Match[] {
  const matches: Match[] = [];
  for (const pattern of patterns) {
    const regex = new RegExp(pattern.source, "gud");
    for (const found of text.matchAll(regex)) {
      const span = found.indices?.[1];
      if (span === undefined) continue;
      const [start, end] = span;
      matches.push({ start, end, validated: false });
    }
  }
  return matches;
}

export const contextPerson: Recognizer = {
  type: "PERSON",
  find: (text) =>
    groupMatches(text, PERSON_PATTERNS).filter(
      ({ start, end }) => !NOT_A_NAME.test(text.slice(start, end).trim()),
    ),
};

export const contextOrganization: Recognizer = {
  type: "ORGANIZATION",
  find: (text) => groupMatches(text, ORGANIZATION_PATTERNS),
};
