import type { EntityType } from "../../shared/entity-type.ts";

/**
 * What pseudonymization replaces (ADR 0017), declared in its own words. Detection's `Entity` has
 * this shape, so the orchestrator passes it as it is and gets the same objects back.
 */
export interface SensitiveValue {
  readonly type: EntityType;
  /** Where it is: offsets in the text of its page, `end` exclusive. */
  readonly span: { readonly page: number; readonly start: number; readonly end: number };
  /** The original value. Never leaves memory. */
  readonly text: string;
  /** One form for every way of writing it: the value that gets hashed (ADR 0004). */
  readonly normalized: string;
  readonly validated: boolean;
}
