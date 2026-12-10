/** In glossary order, which also breaks ties between overlapping entities. */
export const ENTITY_TYPES = [
  "NIF",
  "NIE",
  "CIF",
  "IBAN",
  "NAF",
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

/** Offsets count UTF-16 code units; `end` is exclusive. */
export interface Span {
  readonly page: number;
  readonly start: number;
  readonly end: number;
}

export interface Entity {
  readonly type: EntityType;
  readonly span: Span;
  /** The original value, exactly as written. Never leaves memory. */
  readonly text: string;
  readonly source: "rule" | "ner";
  readonly validated: boolean;
}
