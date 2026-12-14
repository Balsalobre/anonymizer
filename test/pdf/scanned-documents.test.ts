import { describe, expect, test } from "bun:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { anonymizeDocuments } from "../../src/anonymization/index.ts";
import { ruleDetector } from "../../src/detection/index.ts";
import { tesseractRecognizer } from "../../src/extraction/infrastructure/ocr/tesseract-recognizer.ts";
import { pdfExtractor } from "../../src/extraction/infrastructure/pdf/pdfium-extractor.ts";
import { nodeHasher } from "../../src/pseudonymization/infrastructure/crypto/node-hasher.ts";
import { generateFixtures } from "../../tools/fixtures/fixtures.ts";

// The scanned fixtures (spec FIX) through PDFium and tesseract.js, next to the documents they copy,
// against the files in test/golden/pdf. `UPDATE_GOLDEN=1 bun test` rewrites them.

const ROOT = join(import.meta.dir, "..", "..");
const GOLDEN = join(ROOT, "test/golden/pdf");
const KEY = Uint8Array.from({ length: 32 }, (_, index) => index);
const MORNING = "2026-12-10T09:00:00.000Z";
const EVENING = "2026-12-10T21:00:00.000Z";
const NAMES = ["payslip.pdf", "tax-return.pdf", "payslip-scanned.pdf", "tax-return-scanned.pdf"];
const SCANNED = ["payslip-scanned", "tax-return-scanned"];
/** OCR takes a few seconds a page. */
const SLOW = 120_000;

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
      extractor: pdfExtractor(tesseractRecognizer()),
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

const morning = run(MORNING);

interface ReportEntity {
  readonly type: string;
  readonly page: number;
  readonly token?: string;
}

const report = (files: Map<string, string>, name: string) =>
  JSON.parse(files.get(`${name}.json`) ?? "null") as {
    entities: ReportEntity[];
    pagesReadByOcr: number[];
    unreadableWords: number;
  };

const tokens = (files: Map<string, string>, name: string, type: string, page?: number) =>
  new Set(
    report(files, name)
      .entities.filter(
        (entity) => entity.type === type && (page === undefined || entity.page === page),
      )
      .map(({ token }) => token),
  );

describe("scanned documents", () => {
  test(
    "OCR-01 a scanned payslip has the tokens of the payslip, read by OCR",
    async () => {
      const { result, files } = await morning;
      expect(result).toMatchObject({ ok: true, value: NAMES.map(() => ({ status: "done" })) });
      for (const type of ["NIF", "CIF", "IBAN", "NAF", "PHONE", "EMAIL"]) {
        const expected = tokens(files, "payslip", type);
        expect(expected.size).toBeGreaterThan(0);
        expect(tokens(files, "payslip-scanned", type)).toEqual(expected);
      }
      expect(report(files, "payslip-scanned").pagesReadByOcr).toEqual([1]);
    },
    SLOW,
  );

  test(
    "OCR-03 a page full of speckles reads like the clean one",
    async () => {
      const { files } = await morning;
      for (const type of ["NIF", "IBAN"]) {
        expect(tokens(files, "tax-return-scanned", type, 2)).toEqual(
          tokens(files, "tax-return", type, 2),
        );
      }
    },
    SLOW,
  );

  test(
    "OCR-04 the NIF in boxes has the token of the payslip's NIF",
    async () => {
      const { files } = await morning;
      const nif = tokens(files, "payslip", "NIF");
      expect(tokens(files, "tax-return-scanned", "NIF", 1)).toEqual(nif);
      const markdown = files.get("tax-return-scanned.md") ?? "";
      expect(markdown).not.toMatch(/9\s*[|/)\]]\s*9/);
      // Not even with spaces or edges between its characters.
      expect(markdown).not.toMatch(/9\W*9\W*9\W*9\W*5\W*6\W*2\W*7/);
    },
    SLOW,
  );

  test(
    "OCR-06 the NIF turned in the margin is found, without the noise read upright",
    async () => {
      const { files } = await morning;
      const markdown = files.get("tax-return-scanned.md") ?? "";
      const [nif] = tokens(files, "payslip", "NIF");
      expect(markdown).toContain(`Declarante: ${nif}`);
    },
    SLOW,
  );

  test(
    "OCR-09 it reads with no network: code and data come from node_modules",
    async () => {
      // The suite runs in the `offline` service (network_mode: none): reading at all is the proof.
      const { files } = await morning;
      for (const name of SCANNED) {
        expect(JSON.parse(files.get(`${name}.manifest.json`) ?? "null").textExtractor).toMatch(
          /^pdfium [\d.]+; tesseract\.js 7\.0\.0, spa 4\.0\.0, ocr rules 1$/,
        );
      }
    },
    SLOW,
  );

  test(
    "OCR-10 the outputs are the golden files, and the same twice",
    async () => {
      const { files } = await morning;
      const scanned = [...files].filter(([name]) => SCANNED.some((s) => name.startsWith(`${s}.`)));
      expect(scanned.map(([name]) => name).sort()).toEqual([
        "payslip-scanned.json",
        "payslip-scanned.manifest.json",
        "payslip-scanned.md",
        "tax-return-scanned.json",
        "tax-return-scanned.manifest.json",
        "tax-return-scanned.md",
      ]);
      // biome-ignore lint/complexity/useLiteralKeys: TypeScript only allows brackets here.
      if (process.env["UPDATE_GOLDEN"]) {
        await mkdir(GOLDEN, { recursive: true });
        for (const [name, content] of scanned) await Bun.write(join(GOLDEN, name), content);
      }
      for (const [name, content] of scanned) {
        expect(content).toBe(await Bun.file(join(GOLDEN, name)).text());
      }
      const evening = (await run(EVENING)).files;
      for (const name of SCANNED) {
        expect(evening.get(`${name}.md`)).toBe(files.get(`${name}.md`) as string);
        expect(evening.get(`${name}.json`)).toBe(files.get(`${name}.json`) as string);
      }
    },
    SLOW * 2,
  );

  test(
    "OCR-01 none of the values the generator drew is left in a scanned output",
    async () => {
      const { files } = await morning;
      const outputs = [...files].filter(([name]) => SCANNED.some((s) => name.startsWith(`${s}.`)));
      const text = outputs.map(([, content]) => content).join("\n");
      for (const { values } of await generateFixtures()) {
        for (const { type, text: value } of values) {
          if (type === "POSTCODE" || type === "DATE_OF_BIRTH") continue;
          expect(text).not.toContain(value);
        }
      }
    },
    SLOW,
  );
});
