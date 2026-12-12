import type { EntityDetector } from "../../detection/index.ts";
import type { InputFile, TextExtractor } from "../../extraction/index.ts";
import type { Hasher } from "../../pseudonymization/index.ts";
import { chooseReplacements } from "../../pseudonymization/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import type { RunOptions } from "./manifest.ts";
import { findClash } from "./output-names.ts";
import { buildOutputs, scan } from "./pipeline.ts";
import type { OutputWriter } from "./ports.ts";
import { countSurvivors } from "./verify.ts";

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

  const replacements = chooseReplacements(
    scanned.flatMap(({ entities }) => entities),
    (value) => hasher.hmacSha256(options.key, value),
  );
  if (!replacements.ok) return err({ message: replacements.error.message });

  // Verification (ADR 0005): every value found anywhere in the run is searched for in each output.
  const known = scanned.flatMap(({ entities }) => entities);
  const survived = new Map<string, number>();
  const outputs = scanned.flatMap((document) => {
    const built = buildOutputs(document, replacements.value, hasher, options);
    const count = countSurvivors(
      built.map(({ content }) => content),
      known,
    );
    if (count > 0) {
      survived.set(document.input.name, count);
      return [];
    }
    return built;
  });
  for (const output of outputs) await writer.write(output);

  return ok(
    scans.map(({ name, result }): DocumentResult => {
      if (!result.ok) return { status: "failed", name, reason: result.error };
      const count = survived.get(name);
      if (count !== undefined) {
        return {
          status: "failed",
          name,
          reason: `verification failed: ${count} original value(s) survived in the output; nothing was written`,
        };
      }
      const { entities, pagesWithoutText } = result.value;
      const notValidated = entities.filter(({ validated }) => !validated).length;
      return {
        status: "done",
        name,
        entities: entities.length,
        notValidated,
        pagesWithoutText,
      };
    }),
  );
}
