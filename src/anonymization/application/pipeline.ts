import { type Classification, classify } from "../../classification/index.ts";
import { detect, type Entity, type EntityDetector } from "../../detection/index.ts";
import type { Document, InputFile, TextExtractor } from "../../extraction/index.ts";
import {
  chooseReplacements,
  type Hasher,
  type Replacement,
  render,
  replaceEntities,
} from "../../pseudonymization/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import { type RunOptions, renderManifest } from "./manifest.ts";
import { outputNames } from "./output-names.ts";
import type { OutputFile } from "./ports.ts";
import { renderReport } from "./report.ts";
import { countSurvivors } from "./verify.ts";

// The steps of one document, as pure functions (ADR 0003): scan, then build verified outputs.
// Choosing replacements sits between the two, because it needs the entities of every document in
// the run. A run on disk and a preview in memory go through the same three.

export interface ScannedDocument {
  readonly input: InputFile;
  readonly document: Document;
  readonly extractor: string;
  readonly pagesWithoutText: readonly number[];
  readonly pagesReadByOcr: readonly number[];
  readonly unreadableWords: number;
  /** Decided on the original text, before anything is replaced (spec CLS). */
  readonly classification: Classification;
  readonly entities: readonly Entity[];
}

/** Extracts the text and detects its entities. The error says why, for people to read. */
export async function scan(
  input: InputFile,
  extractor: TextExtractor,
  detector: EntityDetector,
): Promise<Result<ScannedDocument, string>> {
  // Outputs keep the input's name, so it must not give anything away (spec PIP-11).
  // As it is, for the rules (a NIF, an email); as words, for the rules and the model, which sees
  // names in the raw name (`a.md`) that are not there. As words, only a person counts: the model
  // reads ordinary words (`Extracto Banco`) as organizations (spec PIP-13).
  const asItIs = detect({ pages: [{ number: 1, text: input.name }] });
  const words = await detector.detect({ pages: [{ number: 1, text: asWords(input.name) }] });
  const person = words.some(({ type, text }) => type === "PERSON" && !isOnlyFileWords(text));
  if (asItIs.length > 0 || person) {
    return err("the file name contains personal data; rename the file");
  }
  const extraction = await extractor.extract(input);
  if (!extraction.ok) return extraction;
  const {
    document,
    extractor: reader,
    pagesWithoutText,
    pagesReadByOcr,
    unreadableWords,
  } = extraction.value;
  return ok({
    input,
    document,
    extractor: reader,
    pagesWithoutText,
    pagesReadByOcr,
    unreadableWords,
    classification: classify(document),
    entities: await detector.detect(document),
  });
}

/** Words that describe a document or a copy of it, never a person (spec PIP-14). */
const FILE_WORDS = new Set([
  "payslip",
  "dense",
  "scanned",
  "scan",
  "bank",
  "statement",
  "tax",
  "return",
  "utility",
  "bill",
  "contract",
  "deed",
  "invoice",
  "copy",
  "final",
  "draft",
  "ocr",
  "nomina",
  "extracto",
  "contrato",
  "factura",
  "escritura",
  "carta",
  "copia",
  "borrador",
  "escaneado",
  "declaracion",
  "renta",
]);

/** True when every word of a name found in a file name is one of {@link FILE_WORDS}. */
function isOnlyFileWords(text: string): boolean {
  const found =
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .match(/\p{L}+/gu) ?? [];
  return found.length > 0 && found.every((word) => FILE_WORDS.has(word));
}

/**
 * A file name as words a model can read: no extension, `_`, `-` and `.` as spaces, and each word
 * with its first letter in capitals, because names in file names are often in lower case.
 */
export function asWords(fileName: string): string {
  return fileName
    .replace(/\.[^.]*$/u, "")
    .replace(/[_.-]+/gu, " ")
    .replace(/(?<![\p{L}\p{N}])\p{Ll}/gu, (letter) => letter.toUpperCase())
    .trim();
}

/** Chooses a replacement for every entity of a run. The error says why, for people to read. */
export function replacementsFor(
  entities: readonly Entity[],
  hasher: Hasher,
  options: RunOptions,
): Result<ReadonlyMap<Entity, Replacement>, string> {
  const chosen = chooseReplacements(entities, (value) => hasher.hmacSha256(options.key, value));
  return chosen.ok ? chosen : err(chosen.error.message);
}

/**
 * Builds the outputs of a document and searches them for every value known in the run (ADR 0005).
 * If one survived, there are no outputs: the error says how many, for people to read.
 */
export function verifiedOutputs(
  document: ScannedDocument,
  replacements: ReadonlyMap<Entity, Replacement>,
  known: readonly Entity[],
  hasher: Hasher,
  options: RunOptions,
): Result<OutputFile[], string> {
  const outputs = buildOutputs(document, replacements, hasher, options);
  const survivors = countSurvivors(
    outputs.map(({ content }) => content),
    known,
  );
  if (survivors === 0) return ok(outputs);
  // Says how many of them this document never held, only another one of the run (spec VER-04).
  const own = countSurvivors(
    outputs.map(({ content }) => content),
    document.entities,
  );
  const elsewhere = survivors - own;
  const where = elsewhere > 0 ? ` (${elsewhere} found only in other documents of the run)` : "";
  return err(
    `verification failed: ${survivors} original value(s) survived in the output${where}; nothing was written`,
  );
}

/** Builds the three outputs of a document. */
function buildOutputs(
  {
    input,
    document,
    extractor,
    pagesWithoutText,
    pagesReadByOcr,
    unreadableWords,
    classification,
    entities,
  }: ScannedDocument,
  replacements: ReadonlyMap<Entity, Replacement>,
  hasher: Hasher,
  options: RunOptions,
): OutputFile[] {
  const replacementFor = (entity: Entity): Replacement => {
    const replacement = replacements.get(entity);
    // A bug, not a failure of the document: better to stop than to write the original value.
    if (replacement === undefined) throw new Error(`No replacement for an entity: ${entity.type}`);
    return replacement;
  };
  const pages = document.pages.map(({ number, text }) => {
    const anonymized = replaceEntities(
      text,
      entities.filter(({ span }) => span.page === number),
      (entity) => render(entity, replacementFor(entity)),
    );
    return document.pages.length > 1 ? `<!-- page ${number} -->\n${anonymized}` : anonymized;
  });
  const names = outputNames(input.name);
  return [
    { name: names.markdown, content: pages.join("\n\n") },
    {
      name: names.report,
      content: renderReport(
        entities,
        replacementFor,
        { pagesWithoutText, pagesReadByOcr, unreadableWords },
        classification,
      ),
    },
    { name: names.manifest, content: renderManifest(input.bytes, hasher, options, extractor) },
  ];
}
