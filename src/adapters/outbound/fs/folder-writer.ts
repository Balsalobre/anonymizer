import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { OutputWriter } from "../../../application/ports.ts";

/** Writes into a folder, which is created with the first file: a run that fails leaves nothing. */
export function folderWriter(folder: string): OutputWriter {
  return {
    async write({ name, content }) {
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, name), content);
    },
  };
}
