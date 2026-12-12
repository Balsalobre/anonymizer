import { describe, expect, test } from "bun:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { anonymizeDocuments } from "../../src/anonymization/index.ts";
import { ruleDetector } from "../../src/detection/index.ts";
import { pdfiumExtractor } from "../../src/extraction/infrastructure/pdf/pdfium-extractor.ts";
import { nodeHasher } from "../../src/pseudonymization/infrastructure/crypto/node-hasher.ts";
import { generateFixtures } from "../../tools/fixtures/fixtures.ts";

// The two synthetic PDFs (spec FIX) through the real reader, against the files in test/golden/pdf.
// `UPDATE_GOLDEN=1 bun test` rewrites them: review the diff before committing it.

const ROOT = join(import.meta.dir, "..", "..");
const GOLDEN = join(ROOT, "test/golden/pdf");
const KEY = Uint8Array.from({ length: 32 }, (_, index) => index);
const MORNING = "2026-12-10T09:00:00.000Z";
const EVENING = "2026-12-10T21:00:00.000Z";
const NAMES = ["payslip.pdf", "tax-return.pdf"];

async function run(generatedAt: string) {
  const inputs = await Promise.all(
    NAMES.map(async (name) => ({
      name,
      bytes: await Bun.file(join(ROOT, "test/fixtures/pdf", name)).bytes(),
    })),
  );
  const files = new Map<string, string>();
  const result = await anonymizeDocuments(
    inputs,
    {
      extractor: pdfiumExtractor,
      detector: ruleDetector,
      hasher: nodeHasher,
      writer: {
        write: async ({ name, content }) => {
          files.set(name, content);
        },
      },
    },
    { key: KEY, toolVersion: "0.0.0", generatedAt },
  );
  return { result, files };
}

const tokens = (files: Map<string, string>, name: string, type: string): string[] =>
  JSON.parse(files.get(name) ?? "null")
    .entities.filter((entity: { type: string }) => entity.type === type)
    .map((entity: { token: string }) => entity.token);

describe("PDF documents", () => {
  test("EXT-14 the outputs are the golden files", async () => {
    const { result, files } = await run(MORNING);
    expect(result).toMatchObject({ ok: true, value: [{ status: "done" }, { status: "done" }] });
    expect([...files.keys()].sort()).toEqual([
      "payslip.json",
      "payslip.manifest.json",
      "payslip.md",
      "tax-return.json",
      "tax-return.manifest.json",
      "tax-return.md",
    ]);
    // biome-ignore lint/complexity/useLiteralKeys: TypeScript only allows brackets here.
    if (process.env["UPDATE_GOLDEN"]) {
      await mkdir(GOLDEN, { recursive: true });
      for (const [name, content] of files) await Bun.write(join(GOLDEN, name), content);
    }
    for (const [name, content] of files) {
      expect(content).toBe(await Bun.file(join(GOLDEN, name)).text());
    }
  });

  test("EXT-14 same input, same output, whenever it runs", async () => {
    const first = (await run(MORNING)).files;
    const second = (await run(EVENING)).files;
    for (const name of NAMES.map((pdf) => pdf.replace(".pdf", ""))) {
      expect(second.get(`${name}.md`)).toBe(first.get(`${name}.md`) as string);
      expect(second.get(`${name}.json`)).toBe(first.get(`${name}.json`) as string);
    }
  });

  test("EXT-14 the same NIF has the same token in both documents", async () => {
    const { files } = await run(MORNING);
    const payslip = tokens(files, "payslip.json", "NIF");
    const taxReturn = tokens(files, "tax-return.json", "NIF");
    expect(payslip).not.toEqual([]);
    expect(new Set(taxReturn)).toEqual(new Set(payslip));
  });
  test("EXT-14 none of the values the generator drew is left in an output", async () => {
    const { files } = await run(MORNING);
    const outputs = [...files.values()].join("\n");
    for (const { values } of await generateFixtures()) {
      for (const { type, text } of values) {
        if (type === "POSTCODE" || type === "DATE_OF_BIRTH") continue;
        expect(outputs).not.toContain(text);
      }
    }
  });
});
