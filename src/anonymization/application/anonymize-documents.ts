import type { EntityDetector } from "../../detection/index.ts";
import type { InputFile, TextExtractor } from "../../extraction/index.ts";
import type { Hasher } from "../../pseudonymization/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import type { RunOptions } from "./manifest.ts";
import { findClash } from "./output-names.ts";
import { replacementsFor, scan, verifiedOutputs } from "./pipeline.ts";
import type { OutputFile, OutputWriter } from "./ports.ts";

export interface Dependencies {
  readonly extractor: TextExtractor;
  readonly detector: EntityDetector;
  readonly hasher: Hasher;
  readonly writer: OutputWriter;
}

export type DocumentResult =
  | {
      readonly status: "done";
      readonly name: string;
      readonly entities: number;
      readonly notValidated: number;
      /** Pages with no text, in a document that has some. */
      readonly pagesWithoutText: readonly number[];
      /** Pages read by OCR, and the words it could not read (spec OCR). */
      readonly pagesReadByOcr: readonly number[];
      readonly unreadableWords: number;
    }
  | { readonly status: "failed"; readonly name: string; readonly reason: string };

/** The whole run failed and nothing was written. */
export interface RunFailure {
  readonly message: string;
}

/**
 * Anonymizes the documents of a run. Nothing is written until all of them have been processed,
 * because a token collision between any two fails the whole run.
 */
export async function anonymizeDocuments(
  inputs: readonly InputFile[],
  { extractor, detector, hasher, writer }: Dependencies,
  options: RunOptions,
): Promise<Result<readonly DocumentResult[], RunFailure>> {
  const clash = findClash(inputs.map(({ name }) => name));
  if (clash !== undefined) return err({ message: clash });

  const scans = await Promise.all(
    inputs.map(async (input) => ({
      name: input.name,
      result: await scan(input, extractor, detector),
    })),
  );
  const scanned = scans.flatMap(({ result }) => (result.ok ? [result.value] : []));

  // Every value found anywhere in the run is searched for in each output.
  const known = scanned.flatMap(({ entities }) => entities);
  const replacements = replacementsFor(known, hasher, options);
  if (!replacements.ok) return err({ message: replacements.error });

  const built = new Map<string, Result<OutputFile[], string>>(
    scanned.map((document) => [
      document.input.name,
      verifiedOutputs(document, replacements.value, known, hasher, options),
    ]),
  );
  for (const outputs of built.values()) {
    if (outputs.ok) for (const output of outputs.value) await writer.write(output);
  }

  return ok(
    scans.map(({ name, result }): DocumentResult => {
      if (!result.ok) return { status: "failed", name, reason: result.error };
      const outputs = built.get(name);
      if (outputs !== undefined && !outputs.ok)
        return { status: "failed", name, reason: outputs.error };
      const { entities, pagesWithoutText, pagesReadByOcr, unreadableWords } = result.value;
      const notValidated = entities.filter(({ validated }) => !validated).length;
      return {
        status: "done",
        name,
        entities: entities.length,
        notValidated,
        pagesWithoutText,
        pagesReadByOcr,
        unreadableWords,
      };
    }),
  );
}
