import { detect } from "../../src/domain/detect.ts";
import type { EntityType } from "../../src/domain/entity.ts";

export interface Found {
  type: EntityType;
  text: string;
  validated: boolean;
}

/** Detects in a one-page document and keeps what most scenarios look at. */
export function scan(text: string): Found[] {
  return detect({ pages: [{ number: 1, text }] }).map(({ type, text, validated }) => ({
    type,
    text,
    validated,
  }));
}

export const valid = (type: EntityType, text: string): Found => ({ type, text, validated: true });

export const invalid = (type: EntityType, text: string): Found => ({
  type,
  text,
  validated: false,
});
