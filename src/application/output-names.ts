export interface OutputNames {
  readonly markdown: string;
  readonly report: string;
  readonly manifest: string;
}

/** `renta.txt` gives `renta.md`, `renta.json` and `renta.manifest.json`. */
export function outputNames(inputName: string): OutputNames {
  const stem = inputName.replace(/\.[^.]*$/, "");
  return { markdown: `${stem}.md`, report: `${stem}.json`, manifest: `${stem}.manifest.json` };
}

/** Says which two inputs would write the same file, if any do. */
export function findClash(inputNames: readonly string[]): string | undefined {
  const writers = new Map<string, string>();
  for (const name of inputNames) {
    for (const output of Object.values(outputNames(name))) {
      // Windows and macOS do not tell `Renta.md` from `renta.md`.
      const file = output.toLowerCase();
      const other = writers.get(file);
      if (other !== undefined) return `${other} and ${name} would both write ${output}`;
      writers.set(file, name);
    }
  }
  return undefined;
}
