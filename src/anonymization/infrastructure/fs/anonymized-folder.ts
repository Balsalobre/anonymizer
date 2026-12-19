import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { err, ok, type Result } from "../../../shared/result.ts";
import type { AnonymizedDocument, AnonymizedFolder } from "../../application/ports.ts";

/** The reports of a run in a folder of the file system, each with its anonymized text. */
export const fileAnonymizedFolder: AnonymizedFolder = {
  read,
  hasManifest,
  readFile: readText,
};

const NOT_REPORTS = /\.manifest\.json$|\.llm\.json$|\.review\.json$|^analysis\.json$/;

async function read(folder: string): Promise<Result<readonly AnonymizedDocument[], "missing">> {
  let entries: string[];
  try {
    entries = await readdir(folder);
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error.code === "ENOENT" || error.code === "ENOTDIR")
    ) {
      return err("missing");
    }
    throw error;
  }
  const files = new Set(entries);
  const names = entries
    .filter((entry) => entry.endsWith(".json") && !NOT_REPORTS.test(entry))
    .map((entry) => entry.slice(0, -".json".length))
    .sort();
  return ok(
    await Promise.all(
      names.map(async (name) => ({
        name,
        report: await readFile(join(folder, `${name}.json`), "utf8"),
        text: files.has(`${name}.md`)
          ? await readFile(join(folder, `${name}.md`), "utf8")
          : undefined,
      })),
    ),
  );
}

async function hasManifest(folder: string): Promise<boolean> {
  try {
    return (await readdir(folder)).some((entry) => entry.endsWith(".manifest.json"));
  } catch {
    return false;
  }
}

async function readText(path: string): Promise<Result<string, "missing">> {
  try {
    return ok(await readFile(path, "utf8"));
  } catch {
    return err("missing");
  }
}
