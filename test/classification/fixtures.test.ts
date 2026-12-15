import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { classify, type DocumentClass } from "../../src/classification/index.ts";
import { extractorByExtension } from "../../src/extraction/index.ts";
import { tesseractRecognizer } from "../../src/extraction/infrastructure/ocr/tesseract-recognizer.ts";
import { pdfExtractor } from "../../src/extraction/infrastructure/pdf/pdfium-extractor.ts";
import { plainTextExtractor } from "../../src/extraction/infrastructure/plain-text/plain-text-extractor.ts";

// Every synthetic fixture (spec FIX), read as a run reads it, gets its class (spec CLS).

const ROOT = join(import.meta.dir, "..", "..");
/** OCR takes a few seconds a page. */
const SLOW = 120_000;

const EXPECTED: Record<string, DocumentClass> = {
  "pdf/tax-return.pdf": "tax_return",
  "pdf/tax-return-scanned.pdf": "tax_return",
  "pdf/payslip.pdf": "payslip",
  "pdf/payslip-scanned.pdf": "payslip",
  "plain-text/payslip.txt": "payslip",
  "pdf/contract.pdf": "contract",
  "pdf/deed.pdf": "deed",
  "pdf/bank-statement.pdf": "bank_statement",
  "pdf/utility-bill.pdf": "utility_bill",
};

describe("classification of the fixtures (spec CLS)", () => {
  test(
    "CLS-01 each fixture, its class",
    async () => {
      const extractor = extractorByExtension({
        ".pdf": pdfExtractor(tesseractRecognizer()),
        ".txt": plainTextExtractor,
      });
      const classes: Record<string, string> = {};
      for (const path of Object.keys(EXPECTED)) {
        const bytes = await Bun.file(join(ROOT, "test/fixtures", path)).bytes();
        const extraction = await extractor.extract({ name: path, bytes });
        if (!extraction.ok) throw new Error(`${path}: ${extraction.error}`);
        const classification = classify(extraction.value.document);
        classes[path] = `${classification.class} by ${classification.method}`;
      }
      expect(classes).toEqual(
        Object.fromEntries(
          Object.entries(EXPECTED).map(([path, name]) => [path, `${name} by rule`]),
        ),
      );
    },
    SLOW,
  );
});
