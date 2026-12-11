import { err } from "../../shared/result.ts";
import type { TextExtractor } from "./ports.ts";

/** Picks the extractor by the extension of the file name, in upper or lower case. */
export function extractorByExtension(
  extractors: Readonly<Record<string, TextExtractor>>,
): TextExtractor {
  return {
    extract: async (input) => {
      const extension = /\.[^.]+$/u.exec(input.name)?.[0].toLowerCase() ?? "";
      const extractor = Object.hasOwn(extractors, extension) ? extractors[extension] : undefined;
      return extractor ? extractor.extract(input) : err("unsupported file type");
    },
  };
}
