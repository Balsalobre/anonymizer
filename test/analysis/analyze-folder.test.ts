import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyzeFolder } from "../../src/anonymization/application/analyze-folder.ts";
import { fileAnonymizedFolder } from "../../src/anonymization/infrastructure/fs/anonymized-folder.ts";
import { folderWriter } from "../../src/anonymization/infrastructure/fs/folder-writer.ts";
import { fileInputFolder } from "../../src/anonymization/infrastructure/fs/input-folder.ts";

// The golden files of the synthetic documents stand for what `run` wrote (spec ANA).

const GOLDEN = join(import.meta.dir, "..", "golden", "pdf");
const NIF_TOKEN = "<NIF_e5c79e87c452>";

let folder: string;
let input: string;
let output: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "anonymizer-analysis-"));
  input = join(folder, "in");
  output = join(folder, "out");
  await mkdir(input);
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const dependencies = {
  anonymizedFolder: fileAnonymizedFolder,
  inputFolder: fileInputFolder,
  writerFor: folderWriter,
};

const golden = (file: string) => readFile(join(GOLDEN, file), "utf8");

/** Twelve payslips of 2025 and the tax return, as a run would have written them. */
async function writeRun(): Promise<void> {
  const [report, text] = [await golden("payslip.json"), await golden("payslip.md")];
  for (let month = 1; month <= 12; month++) {
    const mm = String(month).padStart(2, "0");
    const name = `payslip-2025-${mm}`;
    await writeFile(join(input, `${name}.json`), report);
    await writeFile(
      join(input, `${name}.md`),
      text.replace("01/11/2026 a 30/11/2026", `01/${mm}/2025 a 28/${mm}/2025`),
    );
    await writeFile(join(input, `${name}.manifest.json`), "{}\n");
  }
  await writeFile(join(input, "tax-return.json"), await golden("tax-return.json"));
  await writeFile(join(input, "tax-return.md"), await golden("tax-return.md"));
  await writeFile(join(input, "tax-return.manifest.json"), "{}\n");
}

describe("ANA-15 a folder written by run", () => {
  test("ANA-15 a folder written by run", async () => {
    await writeRun();
    const done = await analyzeFolder({ input, output }, dependencies);
    expect(done.ok).toBe(true);
    expect((await readdir(output)).sort()).toEqual(["analysis.json", "analysis.md"]);

    const analysis = JSON.parse(await readFile(join(output, "analysis.json"), "utf8"));
    expect(analysis.documents).toHaveLength(13);
    expect(analysis.documents.every(({ status }: { status: string }) => status === "used")).toBe(
      true,
    );
    expect(analysis.taxpayers).toHaveLength(1);
    expect(analysis.taxpayers[0].subject).toBe(NIF_TOKEN);
    expect(analysis.taxpayers[0].years[0]).toMatchObject({
      year: 2025,
      source: "tax_return",
      taxReturn: { taxPaidCents: 390975, effectiveRate: 1389 },
      comparison: { grossDifferenceCents: 0, withholdingDifferenceCents: 0 },
    });
    expect(await readFile(join(output, "analysis.md"), "utf8")).toContain("13.89 %");
  });
});

describe("ANA-14 what the analysis contains", () => {
  test("ANA-14 what the analysis contains", async () => {
    await writeRun();
    await analyzeFolder({ input, output }, dependencies);
    const json = await readFile(join(output, "analysis.json"), "utf8");
    expect(json.endsWith("}\n")).toBe(true);

    const keys = (value: unknown): string[] =>
      typeof value !== "object" || value === null
        ? []
        : Object.entries(value).flatMap(([key, inner]) => [key, ...keys(inner)]);
    const parsed = JSON.parse(json);
    const sorted = (value: unknown): boolean =>
      typeof value !== "object" || value === null
        ? true
        : (Array.isArray(value) ||
            Object.keys(value).join() === Object.keys(value).sort().join()) &&
          Object.values(value).every(sorted);
    expect(sorted(parsed)).toBe(true);

    const strings = (value: unknown): string[] =>
      typeof value === "string"
        ? [value]
        : typeof value === "object" && value !== null
          ? Object.values(value).flatMap(strings)
          : [];
    const allowed =
      /^(<[A-Z_]+_[0-9a-f]{12}>|[a-z_-]+|payslip-2025-\d\d|tax-return|tax_return|payslips)$/;
    for (const value of strings(parsed)) expect(value).toMatch(allowed);
    expect(keys(parsed).length).toBeGreaterThan(10);
    // Nothing of the documents' own lines: the words of the golden text are not in the analysis.
    expect(json).not.toContain("Trabajador");
    expect(json).not.toContain("Madrid");
  });

  test("ANA-14 the same folder gives the same bytes", async () => {
    await writeRun();
    await analyzeFolder({ input, output }, dependencies);
    const first = await readFile(join(output, "analysis.json"), "utf8");
    await analyzeFolder({ input, output: join(folder, "again") }, dependencies);
    expect(await readFile(join(folder, "again", "analysis.json"), "utf8")).toBe(first);
  });
});

describe("ANA-13 a report that cannot be read", () => {
  test("ANA-13 a report that cannot be read, and a text that is missing", async () => {
    await writeFile(join(input, "broken.json"), "not json");
    await writeFile(join(input, "broken.md"), "text");
    await writeFile(join(input, "lonely.json"), await golden("payslip.json"));
    const done = await analyzeFolder({ input, output }, dependencies);
    expect(done.ok && done.value.documents.map(({ name, status }) => [name, status])).toEqual([
      ["broken", "unreadable"],
      ["lonely", "unreadable"],
    ]);
  });
});

describe("ANA-16 folders that cannot be analysed", () => {
  test("ANA-16 folders that cannot be analysed", async () => {
    const missing = join(folder, "nothing");
    expect(await analyzeFolder({ input: missing, output }, dependencies)).toEqual({
      ok: false,
      error: `Input not found: ${missing}`,
    });
    expect(await analyzeFolder({ input, output }, dependencies)).toEqual({
      ok: false,
      error: `No reports (.json with .md) in: ${input}`,
    });
    await writeRun();
    expect(await analyzeFolder({ input, output: join(input, "analysis") }, dependencies)).toEqual({
      ok: false,
      error: `The output folder must be outside the input folder: ${input}`,
    });
    expect(await readdir(input)).not.toContain("analysis");
    expect(await readdir(folder)).not.toContain("out");
  });
});
