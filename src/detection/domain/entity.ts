import type { EntityType } from "../../shared/entity-type.ts";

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
  /** One form for every way of writing the same value (ADR 0004). Never leaves memory either. */
  readonly normalized: string;
  readonly source: "rule" | "ner";
  readonly validated: boolean;
}
