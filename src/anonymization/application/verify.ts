import type { Entity } from "../../detection/index.ts";

const MIN_LENGTH = 3;

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * How many known original values are still in the outputs. A value counts only as a whole word, so
 * a short name inside another word is not a survivor. Values are never returned, so a message
 * built from the count cannot leak them.
 */
export function countSurvivors(outputs: readonly string[], entities: readonly Entity[]): number {
  const values = new Set(
    entities.map(({ text }) => text.trim()).filter((value) => value.length >= MIN_LENGTH),
  );
  let survivors = 0;
  for (const value of values) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(value)}(?![\\p{L}\\p{N}])`, "u");
    if (outputs.some((output) => pattern.test(output))) survivors++;
  }
  return survivors;
}
