import type { EntityDetector } from "../../detection/index.ts";
import type { InputFile, TextExtractor } from "../../extraction/index.ts";
import type { Hasher } from "../../pseudonymization/index.ts";
import type { EntityType } from "../../shared/entity-type.ts";
import { ok, type Result } from "../../shared/result.ts";
import type { RunOptions } from "./manifest.ts";
import { replacementsFor, scan, verifiedOutputs } from "./pipeline.ts";
import type { OutputFile } from "./ports.ts";

/** One piece of personal data found in the original, for a screen to highlight. */
export interface PreviewEntity {
  readonly page: number;
  readonly start: number;
  readonly end: number;
  readonly type: EntityType;
  readonly validated: boolean;
}

/** What a person sees for one document: the original, what was found, and the outputs. */
export interface Preview {
  readonly name: string;
  readonly pages: readonly { readonly number: number; readonly text: string }[];
  readonly entities: readonly PreviewEntity[];
  readonly pagesWithoutText: readonly number[];
  readonly outputs: readonly OutputFile[];
}

export interface PreviewDependencies {
  readonly extractor: TextExtractor;
  readonly detector: EntityDetector;
  readonly hasher: Hasher;
}

/**
 * Anonymizes one document and keeps everything in memory. It runs the same steps and the same
 * verification as a run on disk; the error says why it could not, for people to read.
 */
export async function previewDocument(
  input: InputFile,
  { extractor, detector, hasher }: PreviewDependencies,
  options: RunOptions,
): Promise<Result<Preview, string>> {
  const scanned = await scan(input, extractor, detector);
  if (!scanned.ok) return scanned;
  const { document, entities, pagesWithoutText } = scanned.value;

  const replacements = replacementsFor(entities, hasher, options);
  if (!replacements.ok) return replacements;
  const outputs = verifiedOutputs(scanned.value, replacements.value, entities, hasher, options);
  if (!outputs.ok) return outputs;
  return ok({
    name: input.name,
    pages: document.pages.map(({ number, text }) => ({ number, text })),
    entities: entities.map(({ span, type, validated }) => ({
      page: span.page,
      start: span.start,
      end: span.end,
      type,
      validated,
    })),
    pagesWithoutText,
    outputs: outputs.value,
  });
}
