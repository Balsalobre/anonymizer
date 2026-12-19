import {
  type Analysis,
  type AnalyzableDocument,
  analyze,
  renderMarkdown,
} from "../../analysis/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import { toJson } from "./json.ts";
import type { AnonymizedDocument, AnonymizedFolder, InputFolder, OutputWriter } from "./ports.ts";
import { readReport } from "./reports.ts";

export interface AnalyzeFolderRequest {
  /** A folder written by a run. */
  readonly input: string;
  /** A folder outside the input, created with the first file written. */
  readonly output: string;
}

export interface AnalyzeFolderDependencies {
  readonly anonymizedFolder: AnonymizedFolder;
  readonly inputFolder: InputFolder;
  readonly writerFor: (folder: string) => OutputWriter;
}

/**
 * Analyses what a run wrote and writes `analysis.json` and `analysis.md` (spec ANA). The error
 * means nothing was written, and says why, for people to read.
 */
export async function analyzeFolder(
  { input, output }: AnalyzeFolderRequest,
  { anonymizedFolder, inputFolder, writerFor }: AnalyzeFolderDependencies,
): Promise<Result<Analysis, string>> {
  const read = await anonymizedFolder.read(input);
  if (!read.ok) return err(`Input not found: ${input}`);
  if (read.value.length === 0) return err(`No reports (.json with .md) in: ${input}`);
  if (await inputFolder.isInside(output, input)) {
    return err(`The output folder must be outside the input folder: ${input}`);
  }

  const analysis = analyze(read.value.map(toDocument));
  const writer = writerFor(output);
  await writer.write({ name: "analysis.json", content: toJson(analysis) });
  await writer.write({ name: "analysis.md", content: renderMarkdown(analysis) });
  return ok(analysis);
}

/** A report that is not what a run writes is a document that could not be read. */
function toDocument({ name, report, text }: AnonymizedDocument): AnalyzableDocument {
  const unreadable = { name, documentClass: undefined, text: "", entities: [] };
  if (text === undefined) return unreadable;
  const parsed = readReport(report);
  if (parsed === undefined) return unreadable;
  return { name, documentClass: parsed.documentClass, text, entities: parsed.entities };
}
