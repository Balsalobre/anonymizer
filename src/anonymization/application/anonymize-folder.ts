import type { EntityDetector } from "../../detection/index.ts";
import type { TextExtractor } from "../../extraction/index.ts";
import type { Hasher, KeyStore } from "../../pseudonymization/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import { anonymizeDocuments, type DocumentResult } from "./anonymize-documents.ts";
import type { InputFolder, OutputWriter } from "./ports.ts";
import { loadRunOptions, type RunSettings } from "./run-options.ts";

export interface AnonymizeFolderRequest {
  /** A folder of documents, or one document. */
  readonly input: string;
  /** A folder outside the input, created with the first file written. */
  readonly output: string;
  readonly key: string;
}

export interface AnonymizeFolderDependencies {
  readonly inputFolder: InputFolder;
  readonly keyStore: KeyStore;
  readonly extractor: TextExtractor;
  readonly detector: EntityDetector;
  readonly hasher: Hasher;
  readonly writerFor: (folder: string) => OutputWriter;
  readonly settings: RunSettings;
}

export interface FolderRun {
  readonly results: readonly DocumentResult[];
  /** Files of a type nobody reads. */
  readonly skipped: readonly string[];
}

/**
 * Anonymizes what there is at a path into another folder. The error means nothing was written,
 * and says why, for people to read.
 */
export async function anonymizeFolder(
  { input: location, output, key }: AnonymizeFolderRequest,
  dependencies: AnonymizeFolderDependencies,
): Promise<Result<FolderRun, string>> {
  const { inputFolder, keyStore, settings } = dependencies;
  const found = await inputFolder.find(location);
  if (!found.ok) return err(`Input not found: ${location}`);
  const input = found.value;
  if (input.documents.length === 0) return err(`No .txt, .md or .pdf files in: ${location}`);
  // Outputs inside the input would be read as input by the next run, or overwrite it.
  if (await inputFolder.isInside(output, input.folder)) {
    return err(`The output folder must be outside the input folder: ${input.folder}`);
  }

  const options = await loadRunOptions(keyStore, key, settings);
  if (!options.ok) return options;

  const results = await anonymizeDocuments(
    await inputFolder.read(input),
    { ...dependencies, writer: dependencies.writerFor(output) },
    options.value,
  );
  if (!results.ok) return err(results.error.message);
  return ok({ results: results.value, skipped: input.skipped });
}
