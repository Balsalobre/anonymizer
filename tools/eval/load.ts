import { readdir } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import {
  type CorpusDocument,
  type LabelMap,
  MEDDOCAN_LABELS,
  parseBrat,
  parseMarked,
} from "./corpus.ts";

/**
 * A file as written, byte order mark included: `Bun.file().text()` drops it, and the offsets of a
 * BRAT corpus (MEDDOCAN has one) count it.
 */
async function readExact(path: string): Promise<string> {
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(await Bun.file(path).arrayBuffer());
}

export type Format = "marked" | "brat";

export const LABEL_SETS: Readonly<Record<string, LabelMap>> = { meddocan: MEDDOCAN_LABELS };

/** Every `.txt` of a folder, in name order, with its gold. BRAT needs the `.ann` next to it. */
export async function loadCorpus(
  folder: string,
  format: Format,
  labels: LabelMap,
): Promise<CorpusDocument[]> {
  const files = (await readdir(folder)).filter((file) => extname(file) === ".txt").sort();
  const documents: CorpusDocument[] = [];
  for (const file of files) {
    const name = basename(file, ".txt");
    const text = await readExact(join(folder, file));
    if (format === "marked") {
      documents.push(parseMarked(name, text));
    } else {
      const annotations = Bun.file(join(folder, `${name}.ann`));
      if (!(await annotations.exists())) throw new Error(`${name}: there is no ${name}.ann`);
      documents.push(parseBrat(name, text, await readExact(join(folder, `${name}.ann`)), labels));
    }
  }
  return documents;
}
