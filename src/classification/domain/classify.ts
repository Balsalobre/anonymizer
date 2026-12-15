import { FINGERPRINTS, type NamedClass } from "./fingerprints.ts";

/** What classification needs of a document: the text of its pages, in order. */
export interface ClassifiableDocument {
  readonly pages: readonly { readonly text: string }[];
}

/** The class of a document, and what decided it (spec CLS). */
export type Classification =
  | { readonly class: NamedClass; readonly method: "rule"; readonly phrases: readonly string[] }
  | { readonly class: "other"; readonly method: "none" };

const OTHER: Classification = { class: "other", method: "none" };

/**
 * A class wins when the document has at least 2 distinct phrases of it, and more than of any
 * other class. Otherwise it is `other`.
 */
export function classify(document: ClassifiableDocument): Classification {
  const text = ` ${normalize(document.pages.map(({ text }) => text).join(" "))} `;
  const matches = (Object.entries(FINGERPRINTS) as [NamedClass, readonly string[]][])
    .map(([name, phrases]) => ({
      name,
      phrases: phrases.filter((phrase) => text.includes(` ${phrase} `)),
    }))
    .sort((a, b) => b.phrases.length - a.phrases.length);
  const [first, second] = matches;
  if (first === undefined || first.phrases.length < 2) return OTHER;
  if (second !== undefined && second.phrases.length === first.phrases.length) return OTHER;
  return { class: first.name, method: "rule", phrases: first.phrases };
}

/** No accents or other marks, lower case, and one space for every run of non-letters. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
