import type { Context } from "./recognizer.ts";

const WORD = "[\\p{L}\\p{N}]";
const GAP = "[ \\t\\u00A0:.-]*(?:\\r?\\n[ \\t\\u00A0:.-]*)?";
// Enough for the longest label and a generous gap.
const LOOK_BACK = 200;

/** Ignores accents, written as one character or as a letter plus a combining accent. */
const ACCENTED: Readonly<Record<string, string>> = {
  a: "[aáà]\\u0301?",
  e: "[eéè]\\u0301?",
  i: "[iíì]\\u0301?",
  o: "[oóò]\\u0301?",
  u: "[uúù]\\u0301?",
  ".": "\\.",
  " ": "[ \\t\\u00A0]+",
};

/**
 * Tells whether the value that starts at `start` is labelled by one of these labels: right before
 * it, or as the whole cell above it (spec EXT). Write labels in lower case and without accents.
 */
export function labelMatcher(...labels: readonly string[]): LabelMatcher {
  return matcher(labels, `(?<!${WORD})`);
}

/**
 * Like `labelMatcher`, but the label must also start its line or its cell: `Domicilio: …`, and not
 * `Datos del domicilio fiscal de la persona declarante`, where the words after it are no value.
 */
export function cellLabelMatcher(...labels: readonly string[]): LabelMatcher {
  return matcher(labels, `(?:^|(?<=\\n|\\t|[ \\u00A0]{2}))[ \\t\\u00A0]*`);
}

export type LabelMatcher = (text: string, start: number, context: Context) => boolean;

function matcher(labels: readonly string[], lead: string): LabelMatcher {
  const alternatives = pattern(labels);
  // The text is cut LOOK_BACK characters before the value, far more than a label and its gap, so
  // `^` only matches the true start of the text.
  const before = new RegExp(`${lead}(?:${alternatives})(?!${WORD})${GAP}$`, "iu");
  const isCell = isLabel(...labels);
  return (text, start, context) => {
    if (before.test(text.slice(Math.max(0, start - LOOK_BACK), start))) return true;
    const above = context.labelAbove(start);
    return above !== undefined && isCell(above);
  };
}

/** Tells whether a whole piece of text is one of these labels, with an optional `:`. */
export function isLabel(...labels: readonly string[]): (text: string) => boolean {
  const cell = new RegExp(`^[ \\t\\u00A0]*(?:${pattern(labels)})[ \\t\\u00A0:.-]*$`, "iu");
  return (text) => cell.test(text);
}

function pattern(labels: readonly string[]): string {
  return labels
    .map((label) => [...label].map((character) => ACCENTED[character] ?? character).join(""))
    .join("|");
}
