import type { EntityType } from "../../../shared/entity-type.ts";

export interface Match {
  readonly start: number;
  readonly end: number;
  readonly validated: boolean;
}

/** What a rule may ask about the page besides its text. */
export interface Context {
  /** The whole text of the cell right above the one that holds this offset, if known. */
  readonly labelAbove: (offset: number) => string | undefined;
}

/** A rule that finds candidates of one type and validates them. */
export interface Recognizer {
  readonly type: EntityType;
  readonly find: (text: string, context: Context) => Match[];
}

// Pieces of regular expressions, for patterns with the `u` flag.

/** One space, one non-breaking space or one hyphen. */
export const SEPARATOR = "[ \\u00A0-]";
/** A value cannot touch another letter or digit. */
export const NOT_AFTER_WORD = "(?<![\\p{L}\\p{N}])";
export const NOT_BEFORE_WORD = "(?![\\p{L}\\p{N}])";
/** Like NOT_AFTER_WORD, but allows the VAT prefix `ES`. */
export const NOT_AFTER_WORD_OR_VAT = `(?:${NOT_AFTER_WORD}|(?<=${NOT_AFTER_WORD}ES))`;

/** A pattern for whole values, in upper or lower case. */
export function wholeValue(source: string, before: string = NOT_AFTER_WORD): RegExp {
  return new RegExp(`${before}(?:${source})${NOT_BEFORE_WORD}`, "giu");
}

export interface Candidate {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  /** Capturing groups of the pattern; empty string if a group took no part. */
  readonly groups: readonly string[];
}

/**
 * Every match of a global pattern, **including overlapping ones**: the first candidate in a run of
 * digits may be wrong and hide the right one that starts a few characters later.
 */
export function candidates(text: string, pattern: RegExp): Candidate[] {
  const found: Candidate[] = [];
  const regex = new RegExp(pattern);
  let match = regex.exec(text);
  while (match !== null) {
    const [value, ...groups] = match;
    found.push({
      start: match.index,
      end: match.index + value.length,
      text: value,
      groups: groups.map((group) => group ?? ""),
    });
    regex.lastIndex = match.index + 1;
    match = regex.exec(text);
  }
  return found;
}

/** The value without separators, dots or slashes, in upper case. */
export function compact(value: string): string {
  return value.replace(/[ \u00A0./-]/g, "").toUpperCase();
}
