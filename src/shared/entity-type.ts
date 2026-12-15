/**
 * The kinds of personal data, in glossary order, which also breaks ties between overlapping
 * entities. A shared word (ADR 0017): detection finds them, pseudonymization replaces them, and
 * the outputs name them.
 */
export const ENTITY_TYPES = [
  "NIF",
  "NIE",
  "CIF",
  "IBAN",
  "NAF",
  "CONTRIBUTION_ACCOUNT",
  "CUPS",
  "PHONE",
  "EMAIL",
  "POSTCODE",
  "DATE_OF_BIRTH",
  "PERSON",
  "ADDRESS",
  "ORGANIZATION",
] as const;

export type EntityType = (typeof ENTITY_TYPES)[number];
