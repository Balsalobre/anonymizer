import { readAmounts } from "./amounts.ts";

/** A line of an anonymized text, split the way the readers need it (spec ANA). */
export interface Line {
  /** What comes before the first number, without accents, in lower case: `retencion irpf`. */
  readonly label: string;
  readonly text: string;
  readonly amounts: readonly number[];
}

export function readLines(text: string): Line[] {
  return text.split(/\r?\n/).map((raw) => ({
    label: normalize(raw.replace(/^\s*\d+\s*[-.)]?\s*/, "").replace(/\d[\s\S]*$/, "")),
    text: raw,
    amounts: readAmounts(raw),
  }));
}

/** The first line whose label is one of these. */
export function findLine(lines: readonly Line[], labels: readonly string[]): Line | undefined {
  return lines.find(({ label }) => labels.includes(label));
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
