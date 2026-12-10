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
 * Tells whether the value that starts at `start` comes right after one of these labels. Write
 * labels in lower case and without accents.
 */
export function labelMatcher(...labels: string[]): (text: string, start: number) => boolean {
  const sources = labels.map((label) =>
    [...label].map((character) => ACCENTED[character] ?? character).join(""),
  );
  const pattern = new RegExp(`(?<!${WORD})(?:${sources.join("|")})(?!${WORD})${GAP}$`, "iu");
  return (text, start) => pattern.test(text.slice(Math.max(0, start - LOOK_BACK), start));
}
