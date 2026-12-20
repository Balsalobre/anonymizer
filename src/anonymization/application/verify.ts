import type { Entity } from "../../detection/index.ts";

const MIN_LENGTH = 3;

/** A token written by the tool: `<PERSON_0123456789ab>` or a generalization, `<POSTCODE=Madrid>`. */
const TOKEN = /<[A-Z_]+(?:_[0-9a-f]{12}|=[^>]+)>/gu;
/** The same generalization in the JSON output: `"generalized": "Madrid"`. */
const GENERALIZED = /"generalized":\s*"(?:[^"\\]|\\.)*"/gu;

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * How many known original values are still in the outputs. A value counts only as a whole word, so
 * a short name inside another word is not a survivor. What a token says is not searched (VER-03):
 * a generalization shows a province or a year on purpose (spec GEN). Values are never returned, so
 * a message built from the count cannot leak them.
 */
export function countSurvivors(outputs: readonly string[], entities: readonly Entity[]): number {
  const values = new Set(
    entities.map(({ text }) => text.trim()).filter((value) => value.length >= MIN_LENGTH),
  );
  const written = outputs.map((output) => output.replace(TOKEN, " ").replace(GENERALIZED, " "));
  let survivors = 0;
  for (const value of values) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(value)}(?![\\p{L}\\p{N}])`, "u");
    if (written.some((output) => pattern.test(output))) survivors++;
  }
  return survivors;
}
